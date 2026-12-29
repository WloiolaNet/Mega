// Deploy only on the project's Supabase backend. The browser never receives provider credentials.
const SITE = 'https://wloiolanet.github.io';
const APP = SITE + '/Mega/';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async (req: Request): Promise<Response> => {
  const origin = req.headers.get('origin');
  const cors = {'Access-Control-Allow-Origin':SITE,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
  const out = (body: Record<string,unknown>, status=200) => new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
  if(origin && origin !== SITE) return out({status:'failed'},403);
  if(req.method==='OPTIONS') return new Response(null,{status:204,headers:cors});
  if(req.method!=='POST') return out({status:'failed'},405);
  const auth = req.headers.get('authorization');
  if(!auth || !/^Bearer [^\s]+$/.test(auth)) return out({status:'failed'},403);
  const url=Deno.env.get('SUPABASE_URL'), anon=Deno.env.get('SUPABASE_ANON_KEY'), service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const key=Deno.env.get('RESEND_API_KEY'), sender=Deno.env.get('MEGA_INVITE_FROM');
  if(!url||!anon||!service||!key||!sender) return out({status:'not_configured'});
  let code:string;
  try{
    const raw=await req.text();if(raw.length>512) return out({status:'failed'},400);
    const body=JSON.parse(raw);code=body.code;
    if(typeof code!=='string'||!UUID.test(code))return out({status:'failed'},400);
  }catch{return out({status:'failed'},400);}
  const rpc=(name:string,payload:Record<string,unknown>,token:string,apikey:string)=>fetch(url+'/rest/v1/rpc/lab770_'+name,{method:'POST',headers:{Authorization:token,apikey,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)});
  // The RPC authenticates the JWT and verifies actual group permission. Never trust recipient or content from client.
  let data;
  try {
    const prep=await rpc('prepare_email',{p_code:code},auth,anon);
    if(!prep.ok) return out({status:'unavailable'});
    data=await prep.json();
    if(data.status==='accepted')return out({status:'accepted'});
    if(data.status!=='processing'||!UUID.test(data.attempt)||typeof data.to!=='string'||typeof data.group!=='string')return out({status:'unavailable'});
  } catch {return out({status:'unavailable'});}
  let accepted=false, providerId:string|null=null;
  try{
    const group=data.group.replace(/[\r\n\t]/g,' ').slice(0,100);
    const link=APP+'#convite='+encodeURIComponent(code);
    const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'megasena-invite-'+code},body:JSON.stringify({
      from:sender,to:[data.to],subject:'Convite para o MegaSena Lab',
      text:'Você recebeu um convite para ingressar no grupo privado "'+group+'" do MegaSena Lab.\n\nAcesse '+link+'\n\nEntre ou crie uma conta usando o mesmo endereço de e-mail e confirme o endereço, se solicitado. O convite expira em até 7 dias após sua criação. Se não reconhecer o convite, ignore esta mensagem.'
    }),signal:AbortSignal.timeout(15000)});
    if(response.ok){const result=await response.json();accepted=typeof result.id==='string';providerId=accepted?result.id:null;}
  }catch{/* A retry within the provider idempotency window uses the same key. */}
  try{
    const done=await rpc('finish_email',{p_code:code,p_attempt:data.attempt,p_accepted:accepted,p_provider_id:providerId},'Bearer '+service,service);
    if(!done.ok)return out({status:'uncertain'});
  }catch{return out({status:'uncertain'});}
  return out({status:accepted?'accepted':'failed'});
});
