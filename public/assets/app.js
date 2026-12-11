'use strict';
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const S=window.CacedentSchedule,LOGO=$('.brand img').src;
const BASE=location.pathname.match(/^\/review\/[A-Za-z0-9_-]{32,}/)?.[0]||'',connected=!!BASE;
const samples=JSON.parse($('#sample-data').textContent);
let calendar=JSON.parse($('#schedule-data').textContent),timeZone=calendar.timeZone||'America/Lima';
let tab=location.hash==='#propuestas'?'propuestas':'videos',items=[],loading=false,loadError='',toastTimer;
function readSaved(key){try{const v=JSON.parse(localStorage.getItem(key)||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch{return {};}}
let publicationFlow=null;
const downloading=new Set();
let networkPrefs=readSaved('cacedent.redes.v1');
let approvals=readSaved('cacedent.aprobaciones.v3'),dates=readSaved('cacedent.publicaciones.v1');
const paths={tooth:'<path d="M12 4C8 1 3 3 3 8c0 4 1.6 6 2.4 10 .4 2 1 3 2.1 3 2.4 0 1.6-7 4.5-7s2.1 7 4.5 7c1.1 0 1.7-1 2.1-3 .8-4 2.4-6 2.4-10 0-5-5-7-9-4Z"/>',video:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m10 8 6 4-6 4Z"/>',content:'<rect x="5" y="3" width="16" height="17" rx="2"/><path d="M3 7v14h14M9 7h8M9 11h8m-8 4h5"/>',check:'<path d="m5 12 4 4L19 6"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',play:'<path d="m6 3 15 9-15 9Z"/>',left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2m-8 3h2"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'};
const icon=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${paths[n]||paths.content}</svg>`;
$('#video-icon').innerHTML=icon('video');$('#content-icon').innerHTML=icon('content');$('#welcome-art').innerHTML=icon('tooth');$('#close-dialog').innerHTML=icon('close');
function toast(message){clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,5000);}
function persist(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
function contentKey(p){return p.contentVersion||JSON.stringify([p.caption,p.assets?.map(a=>a.id||a.url),p.slides]);}
function isApproved(p){return approvals[p.id]?.contentVersion===contentKey(p);}
function savedDate(p){const value=dates[p.id];return value?.contentVersion===contentKey(p)?value:null;}
function isScheduled(p){return p.status==='scheduled';}
function canSend(p){return connected&&!p.example;}
function dateLabel(iso,full=false){return new Intl.DateTimeFormat('es-PE',{timeZone,weekday:full?'long':'short',day:'numeric',month:full?'long':'short',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(iso));}
function hourLabel(time){const [h,m]=time.split(':').map(Number);return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'a. m.':'p. m.'}`;}
function zoneLabel(){return timeZone==='America/Lima'?'Hora de Perú · UTC−5':timeZone.replaceAll('_',' ');}
function safeURL(value){if(typeof value!=='string'||!value)return '';if(/^data:(video\/mp4|image\/(?:jpeg|png|webp));base64,/.test(value||''))return value;try{const u=new URL(value,document.baseURI);return ['https:','http:','file:'].includes(u.protocol)?u.href:'';}catch{return '';}}
function shortTitle(text,kind){const line=String(text||'').split('\n').find(x=>x.trim())||(kind==='video'?'Video de Cacedent':'Propuesta de Cacedent');return line.length>75?line.slice(0,72)+'…':line;}
function poster(p,index=0){const slide=p.slides[index];return `<div class="poster ${E(slide.style||'light')}"><img src="${E(LOGO)}" alt="" class="poster-logo"><span class="poster-kicker">Para máximas sonrisas</span><h3>${E(slide.title)}</h3><p>${E(slide.text)}</p><span class="poster-mark">${icon('tooth')}</span><span class="poster-footer">Cacedent · Santa Anita</span></div>`;}
function preview(p){if(p.example)return poster(p);const a=p.assets?.[0],src=safeURL(a?.thumbnail||(p.kind!=='video'?a?.url:''));return `${src?`<img src="${E(src)}" alt="${p.kind==='video'?'Portada del video de Cacedent':E(p.title)}" loading="lazy">`:`<span class="media-placeholder">${icon(p.kind==='video'?'video':'content')}</span>`}${p.kind==='video'?`<span class="play">${icon('play')}</span>`:''}`;}
function dateSummary(p){const due=p.dueAt||savedDate(p)?.dueAt;if(!due)return `<div class="publication-date empty-date">${icon('calendar')}<span>Fecha de publicación por elegir</span></div>`;return `<div class="publication-date">${icon('calendar')}<span><small>${isScheduled(p)?'Publicación programada':'Fecha de publicación guardada'}</small><strong>${E(dateLabel(due))}</strong><small>${E(zoneLabel())}</small></span></div>`;}
function networkName(service){return {facebook:'Facebook',instagram:'Instagram',tiktok:'TikTok'}[service]||service;}
function channels(){return calendar.channels||[];}
function networkOn(c){return networkPrefs[c.id]!==undefined?!!networkPrefs[c.id]:c.service==='facebook';}
function selectedChannels(){return channels().filter(c=>c.connected&&networkOn(c));}
function networkControls(){return `<fieldset class="network-list"><legend>¿Dónde quieres publicarlo?</legend>${channels().map(c=>`<label class="network-row"><span class="network-symbol ${E(c.service)}">${E({facebook:'f',instagram:'◎',tiktok:'♪'}[c.service]||'●')}</span><span class="network-label"><strong>${E(networkName(c.service))}</strong><small>${E(c.name)} · ${c.connected?(networkOn(c)?'Se enviará aquí':'No se enviará aquí'):'Sin conexión'}</small></span><input class="network-toggle" type="checkbox" role="switch" aria-label="Enviar a ${E(networkName(c.service))}" data-network="${E(c.id)}" ${networkOn(c)&&c.connected?'checked':''} ${c.connected?'':'disabled'}><span class="toggle-track" aria-hidden="true"></span></label>`).join('')}</fieldset>`;}
function mainAction(p){if(p.status==='sent')return `<div class="success-note">${icon('check')}Publicado</div>`;if(isScheduled(p))return `<div class="success-note">${icon('check')}Programado en Buffer</div>`;return `<button class="button primary" data-action="review" data-id="${E(p.id)}">${savedDate(p)?'Revisar publicación':p.kind==='video'?'Preparar publicación':'Elegir este carrusel'}</button>`;}
function render(){
 const visible=items.filter(p=>(tab==='videos')===(p.kind==='video'));
 $('#video-count').textContent=items.filter(p=>p.kind==='video').length;$('#proposal-count').textContent=items.filter(p=>p.kind!=='video').length;
 $$('[data-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===tab)));$('#panel').setAttribute('aria-labelledby','tab-'+tab);
 $('#section-title').textContent=tab==='videos'?'Tus videos':'Elige un carrusel';$('#section-description').textContent=tab==='videos'?'Mira el video y elige cuándo compartirlo.':'Revisa las imágenes y elige dónde y cuándo publicarlas.';
 $('#connection').innerHTML=channels().map(c=>`<span class="network-badge ${c.connected?'':'offline'}">${E(networkName(c.service))} · ${c.connected?'Conectada':'Sin conexión'}</span>`).join('');$('#cards').classList.toggle('videos-grid',tab==='videos');$('#cards').classList.toggle('carousel-grid',tab!=='videos');$('#example-label').hidden=connected;
 const next=items.map(p=>p.dueAt||savedDate(p)?.dueAt).filter(v=>v&&Date.parse(v)>Date.now()).sort()[0];
 $('#next-publication').innerHTML=icon('calendar')+`<div><small>${next?'Próxima fecha de publicación':'Tu próxima publicación'}</small><strong>${next?E(dateLabel(next)):'Elige cuándo compartir tu contenido'}</strong><span>${E(zoneLabel())}</span></div>`;
 if(loading){$('#cards').innerHTML='<div class="empty">Estamos preparando tu contenido…</div>';return;}
 if(loadError){$('#cards').innerHTML=`<div class="empty"><h3>No pudimos cargar tu contenido</h3><p>${E(loadError)}</p><button class="button secondary" data-action="reload">Volver a intentar</button></div>`;return;}
 if(!visible.length){$('#cards').innerHTML=`<div class="empty">${icon('check')}<h3>Todo al día por aquí</h3><p>Tu equipo dejará aquí el próximo contenido para revisar.</p></div>`;return;}
 $('#cards').innerHTML=visible.map(p=>`<article class="card ${p.kind==='video'?'video-card':''}"><div class="preview ${p.kind==='video'?'video':''}">${p.kind==='video'?`<video src="${E(safeURL(p.assets?.find(a=>a.kind==='video')?.url))}" poster="${E(safeURL(p.assets?.[0]?.thumbnail))}" controls playsinline preload="metadata" aria-label="Video de ${E(p.title)}"></video>`:`<button class="carousel-cover" data-action="review" data-id="${E(p.id)}" aria-label="Ver carrusel: ${E(p.title)}">${preview(p)}</button>`}</div><div class="card-body"><div class="card-top"><span class="type">${p.kind==='video'?'Video · '+E((p.channelServices||['facebook']).map(networkName).join(' · ')):`${p.assets?.length||p.slides?.length||0} imágenes`}</span><span class="status ${isApproved(p)||isScheduled(p)?'approved':''}">${isScheduled(p)?'Programado':isApproved(p)?'Aprobado':'Por revisar'}</span></div><h3>${E(p.title)}</h3>${p.kind==='video'?`<p class="caption">${E(p.caption)}</p>`:''}${p.dueAt||savedDate(p)?.dueAt||p.kind==='video'?dateSummary(p):''}${mainAction(p)}${p.example?'<p class="card-note">Propuesta para revisar con tu equipo.</p>':''}</div></article>`).join('');
}
function show(title,html){$('#dialog-title').textContent=title;$('#dialog-body').innerHTML=html;if(!$('#dialog').open)$('#dialog').showModal();$('#dialog').scrollTop=0;$('#close-dialog').focus({preventScroll:true});}
function close(){$('#dialog').close();$('#dialog').classList.remove('publication-dialog');$$('video').forEach(v=>v.pause());}
function flowSteps(active){return `<div class="flow-steps" aria-label="Pasos de publicación"><span ${active==='review'?'aria-current="step"':''}>Revisa el contenido</span><span ${active==='schedule'?'aria-current="step"':''}>Redes y fecha</span></div>`;}
function startReview(p){
 const saved=savedDate(p),upcoming=S.upcoming(calendar.postingSchedule||[],timeZone);
 publicationFlow={post:p,slide:0,date:saved?.date||upcoming[0]?.date||S.parts(Date.now()+86400000,timeZone).date,time:saved?.time||''};
 reviewContent();
}
function reviewContent(){
 const p=publicationFlow.post;
 $('#dialog').classList.add('publication-dialog');
 let media;
 if(p.kind==='video')media=`<video class="review-video" src="${E(safeURL(p.assets?.find(a=>a.kind==='video')?.url))}" controls playsinline preload="metadata"></video>`;
 else if(p.example)media=`<div class="mini-proposal">${poster(p)}</div>`;
 else media=`<div class="review-gallery"><img id="review-image" src="${E(safeURL(p.assets[publicationFlow.slide].url))}" alt="${E(p.title)}, imagen ${publicationFlow.slide+1}"><div class="review-thumbnails" aria-label="Imágenes en orden de publicación">${p.assets.map((a,i)=>`<button type="button" class="review-thumbnail" data-review-slide="${i}" aria-label="Ver imagen ${i+1}${i===0?', portada':''}" aria-pressed="${i===publicationFlow.slide}"><img src="${E(safeURL(a.url))}" alt=""></button>`).join('')}</div><p class="gallery-help">${p.assets.length} imágenes · Toca una miniatura para verla.</p></div>`;
 show(p.kind==='video'?'Revisa tu video':'Revisa tu carrusel',`${flowSteps('review')}<div class="review-layout"><div>${media}</div><div class="review-copy"><span class="eyebrow">Listo para tu comunidad</span><h3>${E(p.title)}</h3><p>Así se verá el contenido que compartirás.</p><details class="publication-caption"><summary>Ver texto de la publicación</summary><p>${E(p.caption)}</p></details>${p.kind!=='video'&&!p.example?`<div class="download-block"><button class="button secondary" type="button" data-action="download-images" data-id="${E(p.id)}" ${downloading.has(p.id)?'disabled':''}>${icon('download')}<span>${downloading.has(p.id)?'Preparando imágenes…':'Descargar imágenes'}</span></button><p>Archivo ZIP · ${p.assets.length} imágenes originales en orden.</p></div>`:''}<div class="review-note">${icon('calendar')}<p>Después eliges las redes, la fecha y la hora.</p></div></div></div><div class="flow-footer"><span>Continúa cuando hayas revisado el contenido.</span><button class="button primary" type="button" data-action="continue-publication">Continuar</button></div>`);
}
async function downloadImages(p,button){
 if(downloading.has(p.id))return;
 downloading.add(p.id);button.disabled=true;button.setAttribute('aria-busy','true');button.querySelector('span').textContent='Preparando imágenes…';
 try{
  const file=await window.CacedentDownloads.prepare(p.title,p.assets.map(a=>({...a,url:safeURL(a.url)})));
  const url=URL.createObjectURL(file.blob),link=document.createElement('a');
  link.href=url;link.download=file.name;link.hidden=true;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);toast('Descarga preparada. El ZIP contiene las imágenes originales en orden.');
 }catch(error){toast(error.message||'No pudimos preparar la descarga. Vuelve a intentar.');}
 finally{downloading.delete(p.id);const current=$('[data-action="download-images"][data-id="'+CSS.escape(p.id)+'"]');if(current){current.disabled=false;current.removeAttribute('aria-busy');current.querySelector('span').textContent='Descargar imágenes';}}
}
function selectReviewImage(index){
 const p=publicationFlow?.post;if(!p?.assets?.[index])return;
 publicationFlow.slide=index;$('#review-image').src=safeURL(p.assets[index].url);$('#review-image').alt=p.title+', imagen '+(index+1);
 $$('[data-review-slide]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.reviewSlide)===index)));
}
function schedule(p){
 $('#dialog').classList.add('publication-dialog');
 const draft=publicationFlow;
 show('Elige dónde y cuándo',`${flowSteps('schedule')}<form id="schedule-form"><div class="publish-layout"><div class="publish-preview"><img src="${E(safeURL(p.assets?.[0]?.thumbnail||p.assets?.[0]?.url))}" alt="Portada de ${E(p.title)}"><div><span class="eyebrow">${p.kind==='video'?'Tu video':'Tu carrusel'} seleccionado</span><h3>${E(p.title)}</h3><p>${p.kind==='video'?'Video':`${p.assets?.length||p.slides?.length||0} imágenes en orden`}</p><button type="button" class="text-button" data-action="back-review">Volver a revisarlo</button></div></div><div class="publish-options">${networkControls()}<div class="when-heading"><h3>¿Cuándo se publica?</h3><span>${E(zoneLabel())}</span></div><div class="schedule-fields"><label for="publication-date">Fecha<input id="publication-date" type="date" required min="${E(S.parts(Date.now(),timeZone).date)}" value="${E(draft.date)}"></label><label for="publication-time">Hora<input id="publication-time" type="time" required step="60" list="buffer-times" value="${E(draft.time)}"></label></div><datalist id="buffer-times"></datalist><p class="calendar-caption" id="time-options"></p><div class="schedule-summary" id="schedule-summary" aria-live="polite"></div><p class="form-error" id="send-feedback" role="alert" hidden></p></div></div><div class="flow-footer"><span id="publish-help">${canSend(p)?'Al confirmar, apruebas este contenido. Solo se enviará a las redes activadas.':'Se guarda en este navegador. Para enviarlo, usa el panel conectado.'}</span><button class="button primary" type="submit" id="save-schedule">${canSend(p)?'Aprobar y programar':'Guardar publicación'}</button></div></form>`);
 $('#publication-date').addEventListener('change',()=>{updateTimes();updateSummary();});$('#publication-time').addEventListener('input',updateSummary);
 $$('[data-network]').forEach(input=>input.addEventListener('change',()=>{networkPrefs[input.dataset.network]=input.checked;persist('cacedent.redes.v1',networkPrefs);const c=channels().find(c=>c.id===input.dataset.network);input.closest('.network-row').querySelector('small').textContent=c.name+' · '+(input.checked?'Se enviará aquí':'No se enviará aquí');updateSummary();}));
 $('#schedule-form').addEventListener('submit',e=>{e.preventDefault();saveSchedule(p);});updateTimes();updateSummary();
}
function backToReview(){publicationFlow.date=$('#publication-date').value;publicationFlow.time=$('#publication-time').value;reviewContent();}
function updateTimes(){const times=S.timesFor($('#publication-date').value,calendar.postingSchedule||[],timeZone);$('#buffer-times').innerHTML=times.map(t=>`<option value="${E(t)}"></option>`).join('');$('#time-options').textContent=times.length?'Horarios de tu calendario: '+times.map(hourLabel).join(' · '):'Elige la hora que prefieras.';}
function updateSummary(){
 const names=selectedChannels().map(c=>networkName(c.service)),date=$('#publication-date').value,time=$('#publication-time').value;
 $('#send-feedback').hidden=true;$('#save-schedule').disabled=true;
 if(!names.length){$('#schedule-summary').textContent='Activa al menos una red para publicar.';return;}
 if(!date||!time){$('#schedule-summary').textContent='Elige '+(!date&&!time?'la fecha y la hora':!date?'la fecha':'la hora')+' para continuar.';return;}
 try{const due=S.validate(date,time,timeZone);$('#schedule-summary').innerHTML=icon('calendar')+`<div><small>Se publicará en ${E(names.join(' y '))}</small><strong>${E(dateLabel(due,true))}</strong></div>`;$('#save-schedule').disabled=false;}
 catch(error){$('#schedule-summary').textContent=error.message;}
}
async function saveSchedule(p){
 const button=$('#save-schedule'),feedback=$('#send-feedback');let dueAt;
 try{dueAt=S.validate($('#publication-date').value,$('#publication-time').value,timeZone);}catch(error){feedback.textContent=error.message;feedback.hidden=false;return;}
 if(!selectedChannels().length){feedback.textContent='Activa al menos una red.';feedback.hidden=false;return;}approvals[p.id]={contentVersion:contentKey(p)};persist('cacedent.aprobaciones.v3',approvals);
 const selectedNames=selectedChannels().map(c=>networkName(c.service));
 const selected={date:$('#publication-date').value,time:$('#publication-time').value,timeZone,dueAt,channelIds:selectedChannels().map(c=>c.id),contentVersion:contentKey(p)};
 $('#schedule-form').setAttribute('aria-busy','true');$$('#schedule-form input, #schedule-form button').forEach(el=>el.disabled=true);button.textContent=canSend(p)?'Programando en Buffer…':'Guardando…';
 try{
  if(canSend(p)){const result=await api('send',{id:p.id,mode:'scheduled',dueAt,channelIds:selected.channelIds,contentVersion:p.contentVersion});p.status=result.post.status;p.dueAt=result.post.dueAt;p.publications=result.posts||[result.post];if(result.errors?.length)throw Error('Programado en '+result.posts.map(p=>networkName(p.service)).join(', ')+'. Pendiente: '+result.errors.map(e=>networkName(e.service)+': '+e.message).join(' · '));dates[p.id]=selected;persist('cacedent.publicaciones.v1',dates);close();render();show('Tu publicación está programada',`<div class="success-panel"><div class="success-circle">${icon('check')}</div><h3>¡Todo listo!</h3><p>Programado en ${E(selectedNames.join(' · '))}.</p><strong>${E(dateLabel(p.dueAt,true))}</strong><small>${E(zoneLabel())}</small><button class="button primary" data-action="close">Volver a mi contenido</button></div>`);}
  else{dates[p.id]=selected;if(!persist('cacedent.publicaciones.v1',dates))throw Error('Tu navegador no pudo guardar la fecha. Habilita el almacenamiento e inténtalo de nuevo.');close();render();toast('Fecha y hora guardadas. El contenido aún no se ha enviado a Buffer.');}
 }catch(error){$('#schedule-form')?.removeAttribute('aria-busy');$$('#schedule-form input, #schedule-form button').forEach(el=>{el.disabled=!!el.dataset.network&&!channels().find(c=>c.id===el.dataset.network)?.connected;});feedback.textContent=error.message;feedback.hidden=false;button.textContent=canSend(p)?'Aprobar y programar':'Guardar publicación';}
}
async function api(path,body){const response=await fetch(BASE+'/api/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store'});let data;try{data=await response.json();}catch{throw Error('La conexión no está disponible. Vuelve a intentarlo en unos minutos.');}if(!response.ok||data.error)throw Error(data.error||'No se pudo completar la solicitud.');return data;}
async function load(){if(!connected){items=samples.map(p=>({...p,example:!!p.slides}));render();return;}loading=true;render();try{const data=await api('content');calendar={timeZone:data.channel.timezone||'America/Lima',postingSchedule:data.channel.postingSchedule||[],channels:data.channels||[]};timeZone=calendar.timeZone;items=data.posts.map(p=>({...p,title:p.title||shortTitle(p.caption,p.kind)}));loadError='';}catch(error){loadError=error.message;}finally{loading=false;render();}}
document.addEventListener('click',e=>{
 const thumbnail=e.target.closest('[data-review-slide]');if(thumbnail)return selectReviewImage(Number(thumbnail.dataset.reviewSlide));
 const b=e.target.closest('[data-action]');if(!b)return;const action=b.dataset.action;
 if(action==='close')return close();if(action==='reload')return load();
 if(action==='continue-publication')return schedule(publicationFlow.post);
 if(action==='back-review')return backToReview();
 const p=items.find(p=>p.id===b.dataset.id);if(!p)return;if(action==='download-images')return downloadImages(p,b);if(action==='review')startReview(p);
});
$$('[data-tab]').forEach(b=>b.addEventListener('click',()=>{tab=b.dataset.tab;location.hash=tab;render();}));$('#close-dialog').addEventListener('click',close);$('#dialog').addEventListener('close',()=>$$('video').forEach(v=>v.pause()));$('#dialog').addEventListener('click',e=>{if(e.target===$('#dialog')){const r=$('#dialog').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});window.addEventListener('hashchange',()=>{tab=location.hash==='#propuestas'?'propuestas':'videos';render();});$$('[role="tab"]').forEach(b=>b.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const other=$$('[role="tab"]').find(v=>v!==b);other.focus();other.click();}}));load();
