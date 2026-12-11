import CATALOG from './catalog.json' with {type:'json'};
const API='https://api.buffer.com';
const fields='id text status dueAt assets { id mimeType source thumbnail } channel { id name service }';
const publishing=new Set();
class APIError extends Error {constructor(message,status=400){super(message);this.status=status;}}
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});}
function constantEqual(a,b){if(typeof a!=='string'||typeof b!=='string')return false;let mismatch=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)mismatch|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return mismatch===0;}
async function graph(env,query,variables={}){
 if(!env.BUFFER_API_KEY)throw new APIError('La conexión con Buffer aún no está lista.',503);
 let response;try{response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+env.BUFFER_API_KEY},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(25000)});}catch{throw new APIError('Buffer no respondió. Revisa el estado del contenido en Buffer antes de volver a enviarlo.',502);}
 if(response.status===429)throw new APIError('Buffer ha recibido muchas solicitudes. Espera unos minutos e inténtalo de nuevo.',429);
 if(response.status===401||response.status===403)throw new APIError('La conexión con Buffer necesita que el equipo revise sus permisos.',502);
 let result;try{result=await response.json();}catch{throw new APIError('No pudimos leer la respuesta de Buffer.',502);}
 if(!response.ok||result.errors?.length)throw new APIError('Buffer no pudo completar esta solicitud. El equipo debe revisar los permisos y el estado del contenido.',502);
 return result.data;
}
async function version(p){const bytes=new TextEncoder().encode(JSON.stringify({id:p.id,text:p.text,assets:p.assets}));const hash=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');}
function assetURL(s){try{const u=new URL(s);return u.protocol==='https:'?u.href:null;}catch{return null;}}
async function visiblePost(p){const assets=(p.assets||[]).map(a=>({id:a.id,kind:String(a.mimeType||'').startsWith('video/')?'video':'image',url:assetURL(a.source),thumbnail:assetURL(a.thumbnail)})).filter(a=>a.url);return {id:p.id,caption:p.text||'',status:p.status,dueAt:p.dueAt||null,kind:assets.some(a=>a.kind==='video')?'video':'carousel',assets,contentVersion:await version(p)};}

const extraChannelIds=['6b1ba09f5ead0a865d915a61','6b1b74e45ead0a865d8ea323'];
function allowedIds(env){return [...new Set([env.BUFFER_CHANNEL_ID,...extraChannelIds])];}
function allowedChannels(list,env){return (list||[]).filter(c=>allowedIds(env).includes(c.id)&&['facebook','instagram','tiktok'].includes(c.service));}
async function bufferState(env){
 let after=null,all=[],pages=0,channel,channels;
 const query=`query CacedentContent($organization:OrganizationId!,$channel:ChannelId!,$ids:[ChannelId!]!,$after:String){channel(input:{id:$channel}){id name service timezone postingSchedule{day paused times} isDisconnected isLocked isQueuePaused} channels(input:{organizationId:$organization}){id name service timezone isDisconnected isLocked isQueuePaused} posts(first:50,after:$after,input:{organizationId:$organization,filter:{channelIds:$ids,status:[draft,scheduled]}}){edges{node{${fields}}}pageInfo{hasNextPage endCursor}}}`;
 do{
  const data=await graph(env,query,{organization:env.BUFFER_ORGANIZATION_ID,channel:env.BUFFER_CHANNEL_ID,ids:allowedIds(env),after});
  if(data.channel?.id!==env.BUFFER_CHANNEL_ID||data.channel.service!=='facebook')throw new APIError('La cuenta de Cacedent necesita revisión.',409);
  channel=data.channel;channels=allowedChannels(data.channels||[data.channel],env);
  all.push(...data.posts.edges.map(e=>e.node).filter(p=>allowedIds(env).includes(p.channel?.id)));
  after=data.posts.pageInfo.hasNextPage?data.posts.pageInfo.endCursor:null;
  if(++pages>=10&&after)throw new APIError('Hay demasiado contenido para cargar. Organiza tus publicaciones en Buffer y vuelve a intentarlo.',409);
 }while(after);
 return {all,channel,channels};
}
async function loadPosts(env){
 const {all,channel,channels}=await bufferState(env),used=new Set(),posts=[];
 for(const creative of CATALOG){
  const matches=all.filter(p=>p.text===creative.text);matches.forEach(p=>used.add(p.id));
  const scheduled=matches.filter(p=>p.status==='scheduled');
  const v=await visiblePost(creative);v.title=creative.title;v.channelServices=scheduled.length?scheduled.map(p=>p.channel.service):[];
  if(scheduled.length){v.status='scheduled';v.dueAt=scheduled[0].dueAt;v.publications=scheduled.map(p=>({id:p.id,service:p.channel.service,dueAt:p.dueAt}));}
  posts.push(v);
 }
 for(const p of all){if(!used.has(p.id)){const v=await visiblePost(p);v.channelServices=[p.channel.service];posts.push(v);}}
 return {posts,channel:{name:'Cacedent',timezone:channel.timezone||'America/Lima',postingSchedule:channel.postingSchedule||[],service:'facebook'},channels:channels.map(c=>({id:c.id,name:c.name,service:c.service,connected:!c.isDisconnected&&!c.isLocked}))};
}
async function sendPost(request,env){
 let body;try{body=await request.json();}catch{throw new APIError('La solicitud está incompleta.');}
 if(!body||typeof body.id!=='string'||body.id.length>200||body.mode!=='scheduled'||typeof body.contentVersion!=='string')throw new APIError('Revisa el contenido y vuelve a aprobarlo.');
 if(!Array.isArray(body.channelIds)||!body.channelIds.length||body.channelIds.length>3)throw new APIError('Activa al menos una red para programar.');
 const ids=[...new Set(body.channelIds)];if(ids.some(id=>!allowedIds(env).includes(id)))throw new APIError('Selecciona únicamente las redes de Cacedent.',403);
 const timestamp=typeof body.dueAt==='string'&&body.dueAt.length<=35&&/Z$/.test(body.dueAt)?Date.parse(body.dueAt):NaN;
 if(!Number.isFinite(timestamp)||timestamp<Date.now()+120000)throw new APIError('Elige una fecha y hora al menos dos minutos después de ahora.');
 const dueAt=new Date(timestamp).toISOString();
 if(publishing.has(body.id))throw new APIError('Este contenido ya se está programando. Espera un momento.',409);publishing.add(body.id);
 try{
  const creative=CATALOG.find(p=>p.id===body.id);
  const source=creative||(await graph(env,`query ReviewCacedentPost($id:PostId!){post(input:{id:$id}){${fields}}}`,{id:body.id})).post;
  if(!source||!allowedIds(env).includes(source.channel?.id))throw new APIError('Este contenido no pertenece a Cacedent.',403);
  if(await version(source)!==body.contentVersion)throw new APIError('El contenido cambió. Recarga y revísalo antes de programar.',409);
  if(!['draft','scheduled'].includes(source.status))throw new APIError('Este contenido ya no se puede programar desde aquí.',409);
  const state=await bufferState(env);
  const selected=ids.map(id=>state.channels.find(c=>c.id===id));
  if(selected.some(c=>!c||c.isDisconnected||c.isLocked))throw new APIError('Una de las redes seleccionadas necesita reconexión en Buffer.',409);
  if(selected.some(c=>c.isQueuePaused))throw new APIError('Una red seleccionada está pausada en Buffer. Reactívala o desactívala para este envío.',409);
  const posts=[],errors=[];
  for(const c of selected){
   try{
    const duplicate=state.all.find(p=>p.channel.id===c.id&&p.status==='scheduled'&&p.text===source.text&&Date.parse(p.dueAt)===timestamp);
    if(duplicate){posts.push({id:duplicate.id,status:'scheduled',dueAt:duplicate.dueAt,channelId:c.id,service:c.service,alreadySent:true});continue;}
    let result;
    if(!creative&&c.id===source.channel.id){
     if(source.status!=='draft')throw new APIError('Esta red ya tiene otra fecha programada. Revísala en Buffer.',409);
     result=(await graph(env,'mutation ScheduleCacedent($input:EditPostInput!){editPost(input:$input){... on PostActionSuccess{post{id status dueAt}}... on MutationError{message}}}',{input:{id:source.id,mode:'customScheduled',dueAt,schedulingType:'automatic',saveToDraft:false}})).editPost;
    }else{
     const hasVideo=source.assets.some(a=>String(a.mimeType).startsWith('video/'));
     const metadata=c.service==='instagram'?{instagram:{type:hasVideo?'reel':'post',shouldShareToFeed:true,...(creative?{isAiGenerated:true}:{})}}:c.service==='facebook'?{facebook:{type:hasVideo?'reel':'post'}}:{tiktok:{isBrandOrganic:true,...(creative?{isAiGenerated:true,title:creative.title||'Cacedent'}:{})}};
     const assets=source.assets.map(a=>({[String(a.mimeType).startsWith('video/')?'video':'image']:creative?{url:a.source}:{id:a.id}}));
     result=(await graph(env,'mutation CreateCacedentPublication($input:CreatePostInput!){createPost(input:$input){... on PostActionSuccess{post{id status dueAt}}... on MutationError{message}}}',{input:{text:source.text,channelId:c.id,assets,metadata,mode:'customScheduled',dueAt,schedulingType:'automatic',saveToDraft:false,needsApproval:false}})).createPost;
    }
    if(!result?.post||result.post.status!=='scheduled'||!result.post.dueAt)throw new APIError(result?.message||'Buffer no confirmó esta publicación. Revisa esta red en Buffer antes de reintentar.',409);
    posts.push({...result.post,channelId:c.id,service:c.service});
   }catch(error){errors.push({service:c.service,message:error instanceof APIError?error.message:'No se pudo programar en esta red.'});}
  }
  if(!posts.length)throw new APIError(errors.map(e=>e.service+': '+e.message).join(' · ')||'No se programó ninguna publicación.',409);
  return {post:posts[0],posts,errors};
 }finally{publishing.delete(body.id);}
}
export async function handle(request,env,html){const url=new URL(request.url);const match=url.pathname.match(/^\/review\/([A-Za-z0-9_-]{32,})(\/api\/(?:content|send))?\/?$/);const apiRequest=url.pathname.includes('/api/');if(url.pathname==='/'&&request.method==='GET')return page(html);
 if(!match||!env.REVIEW_LINK_TOKEN||!constantEqual(match[1],env.REVIEW_LINK_TOKEN)){return apiRequest?json({error:'Este enlace de revisión no está disponible.'},403):new Response('Este enlace de revisión no está disponible.',{status:404,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});}
 if(!match[2]&&request.method==='GET')return page(html);
 try{if(match[2]==='/api/content'&&request.method==='GET')return json(await loadPosts(env));if(match[2]==='/api/send'&&request.method==='POST'){const origin=request.headers.get('Origin');if(origin!==url.origin)throw new APIError('Abre este contenido desde su enlace de revisión.',403);if(!request.headers.get('Content-Type')?.startsWith('application/json'))throw new APIError('Formato de solicitud no válido.',415);return json(await sendPost(request,env));}return json({error:'Acción no disponible.'},405);}catch(error){return json({error:error instanceof APIError?error.message:'No se pudo completar la solicitud. Vuelve a cargar el contenido.'},error instanceof APIError?error.status:500);}}
function page(html){return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src data:; img-src 'self' data: https:; media-src data: https:; connect-src 'self' https://raw.githubusercontent.com; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com; base-uri 'none'; form-action 'self'"}});}
