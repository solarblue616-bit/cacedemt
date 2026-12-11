(function(root){
  'use strict';
  const DAYS=['sun','mon','tue','wed','thu','fri','sat'];
  function parts(value,timeZone='America/Lima'){
    const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(value)).map(p=>[p.type,p.value]));
    return {date:`${p.year}-${p.month}-${p.day}`,time:`${p.hour}:${p.minute}`};
  }
  function toISO(date,time,timeZone='America/Lima'){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time||''))throw Error('Elige una fecha y una hora de publicación.');
    const [y,m,d]=date.split('-').map(Number),[h,min]=time.split(':').map(Number);
    const wall=Date.UTC(y,m-1,d,h,min);
    if(new Date(wall).toISOString().slice(0,10)!==date)throw Error('Revisa la fecha de publicación.');
    let guess=wall;
    for(let i=0;i<4;i++){const p=parts(guess,timeZone);const delta=wall-Date.parse(`${p.date}T${p.time}:00Z`);if(!delta)break;guess+=delta;}
    const p=parts(guess,timeZone);
    if(p.date!==date||p.time!==time)throw Error('Esa hora no está disponible en esta zona horaria. Elige otra.');
    return new Date(guess).toISOString();
  }
  function validate(date,time,timeZone,now=Date.now()){
    const iso=toISO(date,time,timeZone);
    if(Date.parse(iso)<now+120000)throw Error('Elige una hora al menos dos minutos después de ahora.');
    return iso;
  }
  function timesFor(date,schedule=[],timeZone='America/Lima',now=Date.now()){
    const day=DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()];
    const entry=schedule.find(s=>s.day===day&&!s.paused);
    return [...new Set(entry?.times||[])].filter(t=>{try{return Date.parse(toISO(date,t,timeZone))>=now+120000;}catch{return false;}}).sort();
  }
  function upcoming(schedule,timeZone,now=Date.now(),limit=7){
    const start=Date.parse(parts(now,timeZone).date+'T12:00:00Z'),result=[];
    for(let i=0;i<21&&result.length<limit;i++){const date=new Date(start+i*86400000).toISOString().slice(0,10),times=timesFor(date,schedule,timeZone,now);if(times.length)result.push({date,times});}
    return result;
  }
  const api={parts,toISO,validate,timesFor,upcoming};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.CacedentSchedule=api;
})(typeof window!=='undefined'?window:globalThis);
