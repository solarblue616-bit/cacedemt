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
async function loadPosts(env){let after=null,all=[],pages=0,channel;const query=`query CacedentContent($organization:OrganizationId!,$channel:ChannelId!,$after:String){channel(input:{id:$channel}){id name service isDisconnected isLocked isQueuePaused timezone postingSchedule{day paused times}} posts(first:50,after:$after,input:{organizationId:$organization,filter:{channelIds:[$channel],status:[draft,buffer]}}){edges{node{${fields}}}pageInfo{hasNextPage endCursor}}}`;
 do{const data=await graph(env,query,{organization:env.BUFFER_ORGANIZATION_ID,channel:env.BUFFER_CHANNEL_ID,after});if(data.channel?.id!==env.BUFFER_CHANNEL_ID||data.channel?.service!=='facebook')throw new APIError('Esta conexión no corresponde al Facebook de Cacedent.',409);if(data.channel.isDisconnected||data.channel.isLocked)throw new APIError('La página de Facebook debe reconectarse en Buffer.',409);channel=data.channel;for(const edge of data.posts.edges){if(edge.node.channel.id===env.BUFFER_CHANNEL_ID)all.push(await visiblePost(edge.node));}after=data.posts.pageInfo.hasNextPage?data.posts.pageInfo.endCursor:null;pages++;if(pages>=10&&after)throw new APIError('Hay más contenido del que podemos mostrar. Organiza los borradores en Buffer y vuelve a cargar.',409);}while(after);
 return {posts:all,channel:{name:'Cacedent',service:'facebook',timezone:channel.timezone||'America/Lima',postingSchedule:channel.postingSchedule||[],isQueuePaused:!!channel.isQueuePaused}};
}
async function sendPost(request,env){
 let body;try{body=await request.json();}catch{throw new APIError('La solicitud está incompleta.');}
 if(!body||typeof body.id!=='string'||!body.id||body.id.length>200||body.mode!=='scheduled'||typeof body.contentVersion!=='string')throw new APIError('Revisa el contenido y vuelve a aprobarlo.');
 const timestamp=typeof body.dueAt==='string'&&body.dueAt.length<=35&&/Z$/.test(body.dueAt)?Date.parse(body.dueAt):NaN;
 if(!Number.isFinite(timestamp)||timestamp<Date.now()+120000)throw new APIError('Elige una fecha y una hora al menos dos minutos después de ahora.');
 const dueAt=new Date(timestamp).toISOString(),id=body.id;
 if(publishing.has(id))throw new APIError('Este contenido ya se está programando. Espera un momento.',409);
 publishing.add(id);
 try{
  const data=await graph(env,`query ReviewCacedentPost($id:PostId!,$channel:ChannelId!){post(input:{id:$id}){${fields}} channel(input:{id:$channel}){id isQueuePaused isDisconnected isLocked}}`,{id,channel:env.BUFFER_CHANNEL_ID});
  const post=data.post;
  if(!post||post.channel?.id!==env.BUFFER_CHANNEL_ID)throw new APIError('Este contenido no pertenece a Cacedent.',403);
  if(await version(post)!==body.contentVersion)throw new APIError('El equipo actualizó este contenido. Recarga la página y revísalo antes de programarlo.',409);
  if(post.status==='buffer'){
   if(Date.parse(post.dueAt)===timestamp)return {post:{id:post.id,status:post.status,dueAt:post.dueAt},alreadySent:true};
   throw new APIError('Este contenido ya tiene otra fecha en Buffer. Recarga para ver la programación actual.',409);
  }
  if(post.status!=='draft')throw new APIError('Este contenido ya no está disponible para programación.',409);
  if(data.channel?.id!==env.BUFFER_CHANNEL_ID||data.channel.isDisconnected||data.channel.isLocked)throw new APIError('La página de Facebook debe reconectarse en Buffer.',409);
  if(data.channel.isQueuePaused)throw new APIError('La publicación está pausada en Buffer. Reactívala allí antes de programar.',409);
  const result=(await graph(env,'mutation ScheduleCacedent($input:EditPostInput!){editPost(input:$input){... on PostActionSuccess{post{id status dueAt}}... on MutationError{message}}}',{input:{id,mode:'customScheduled',dueAt,schedulingType:'automatic',saveToDraft:false}})).editPost;
  if(!result?.post||result.post.status!=='buffer'||!result.post.dueAt)throw new APIError('Buffer no confirmó la programación. Revisa el estado de la publicación en Buffer antes de volver a intentarlo.',409);
  return {post:result.post};
 }finally{publishing.delete(id);}
}
export async function handle(request,env,html){const url=new URL(request.url);const match=url.pathname.match(/^\/review\/([A-Za-z0-9_-]{32,})(\/api\/(?:content|send))?\/?$/);const apiRequest=url.pathname.includes('/api/');if(url.pathname==='/'&&request.method==='GET')return page(html);
 if(!match||!env.REVIEW_LINK_TOKEN||!constantEqual(match[1],env.REVIEW_LINK_TOKEN)){return apiRequest?json({error:'Este enlace de revisión no está disponible.'},403):new Response('Este enlace de revisión no está disponible.',{status:404,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});}
 if(!match[2]&&request.method==='GET')return page(html);
 try{if(match[2]==='/api/content'&&request.method==='GET')return json(await loadPosts(env));if(match[2]==='/api/send'&&request.method==='POST'){const origin=request.headers.get('Origin');if(origin!==url.origin)throw new APIError('Abre este contenido desde su enlace de revisión.',403);if(!request.headers.get('Content-Type')?.startsWith('application/json'))throw new APIError('Formato de solicitud no válido.',415);return json(await sendPost(request,env));}return json({error:'Acción no disponible.'},405);}catch(error){return json({error:error instanceof APIError?error.message:'No se pudo completar la solicitud. Vuelve a cargar el contenido.'},error instanceof APIError?error.status:500);}}
function page(html){return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src data:; img-src 'self' data: https:; media-src data: https:; connect-src 'self'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com; base-uri 'none'; form-action 'self'"}});}
