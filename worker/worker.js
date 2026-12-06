// PadelCoachly Discovery — Cloudflare Worker
// Configure secrets: GITHUB_TOKEN (fine-grained, Contents: Read and write)
// Configure variable: GITHUB_REPO = salonso-dev/PadelCoachly-Responses
const ALLOWED_ORIGIN = "https://salonso-dev.github.io";
const MAX_BYTES = 30000;
function respond(body,status=200,origin=ALLOWED_ORIGIN) {
 return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Access-Control-Allow-Origin":origin,"Vary":"Origin","Cache-Control":"no-store"}});
}
export default {
 async fetch(request,env) {
  const origin=request.headers.get("Origin");
  if(request.method==="OPTIONS") {
   if(origin!==ALLOWED_ORIGIN)return new Response(null,{status:403});
   return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":ALLOWED_ORIGIN,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Access-Control-Max-Age":"600","Vary":"Origin"}});
  }
  if(request.method!=="POST")return respond({error:"Method not allowed"},405);
  if(origin!==ALLOWED_ORIGIN)return respond({error:"Origin not allowed"},403);
  const type=request.headers.get("Content-Type")||"";
  if(!type.toLowerCase().startsWith("application/json"))return respond({error:"JSON required"},415);
  if(Number(request.headers.get("Content-Length")||0)>MAX_BYTES)return respond({error:"Too large"},413);
  const raw=await request.text();
  if(raw.length>MAX_BYTES)return respond({error:"Too large"},413);
  let payload;
  try {payload=JSON.parse(raw);} catch {return respond({error:"Invalid JSON"},400);}
  if(!payload||typeof payload!=="object"||!payload.answers||typeof payload.answers!=="object"||Array.isArray(payload.answers))return respond({error:"Invalid form"},400);
  const answers=Object.fromEntries(Object.entries(payload.answers).slice(0,40).map(([k,v])=>[String(k).slice(0,200),String(v??"").slice(0,5000)]));
  if(!Object.values(answers).some(v=>v.trim()))return respond({error:"Empty form"},400);
  if(!env.GITHUB_TOKEN||!env.GITHUB_REPO)return respond({error:"Server not configured"},503);
  const id=crypto.randomUUID();
  const doc=JSON.stringify({id,receivedAt:new Date().toISOString(),answers},null,2);
  const bytes=new TextEncoder().encode(doc);
  let binary="";for(const b of bytes)binary+=String.fromCharCode(b);
  const content=btoa(binary);
  const repo=env.GITHUB_REPO;
  if(!/^[-\w]+\/[-\w.]+$/.test(repo))return respond({error:"Invalid repository config"},503);
  const url="https://api.github.com/repos/"+repo+"/contents/responses/"+id+".json";
  try {
   const res=await fetch(url,{method:"PUT",headers:{"Authorization":"Bearer "+env.GITHUB_TOKEN,"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"PadelCoachly-Discovery"} ,body:JSON.stringify({message:"Add discovery response "+id,content})});
   if(!res.ok)return respond({error:"Could not save response"},502);
   return respond({ok:true,id},201);
  }catch{return respond({error:"Could not reach storage"},502);}
 }
};