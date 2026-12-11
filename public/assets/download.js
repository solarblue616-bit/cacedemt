(function(root){
 'use strict';
 const encoder=new TextEncoder();
 const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let bit=0;bit<8;bit++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
 function crc32(bytes){let crc=0xffffffff;for(const byte of bytes)crc=crcTable[(crc^byte)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
 function slug(title){return String(title||'carrusel').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,90)||'carrusel';}
 function imageExtension(type){return {'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif'}[String(type).split(';')[0].trim().toLowerCase()];}
 // Store original bytes in a ZIP: no image conversion or recompression.
 function zip(files){
  const local=[],central=[];let offset=0,centralSize=0;
  if(!files.length||files.length>65535)throw Error('No hay imágenes disponibles para descargar.');
  for(const file of files){
   const name=encoder.encode(file.name),bytes=file.bytes,crc=crc32(bytes);
   const header=new Uint8Array(30+name.length),h=new DataView(header.buffer);
   h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint16(12,0x21,true);
   h.setUint32(14,crc,true);h.setUint32(18,bytes.length,true);h.setUint32(22,bytes.length,true);h.setUint16(26,name.length,true);header.set(name,30);
   const entry=new Uint8Array(46+name.length),e=new DataView(entry.buffer);
   e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);e.setUint16(6,20,true);e.setUint16(8,0x800,true);e.setUint16(14,0x21,true);
   e.setUint32(16,crc,true);e.setUint32(20,bytes.length,true);e.setUint32(24,bytes.length,true);e.setUint16(28,name.length,true);e.setUint32(42,offset,true);entry.set(name,46);
   local.push(header,bytes);central.push(entry);offset+=header.length+bytes.length;centralSize+=entry.length;
  }
  const end=new Uint8Array(22),e=new DataView(end.buffer);
  e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
  return new Blob([...local,...central,end],{type:'application/zip'});
 }
 async function prepare(title,assets){
  const name='cacedent-'+slug(title),images=assets.filter(a=>a.kind==='image');
  if(!images.length)throw Error('Este contenido no tiene imágenes disponibles.');
  const files=[];
  for(let i=0;i<images.length;i++){
   let response;try{response=await fetch(images[i].url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)});}catch{throw Error('No pudimos descargar las imágenes. Revisa tu conexión y vuelve a intentar.');}
   if(!response.ok)throw Error('Una imagen no está disponible. Inténtalo de nuevo en unos minutos.');
   const image=await response.blob(),extension=imageExtension(image.type);
   if(!extension||!image.size)throw Error('Una imagen no tiene un formato de descarga válido.');
   files.push({name:`${name}-${String(i+1).padStart(2,'0')}.${extension}`,bytes:new Uint8Array(await image.arrayBuffer())});
  }
  return {name:name+'.zip',blob:zip(files)};
 }
 const api={zip,slug,prepare};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.CacedentDownloads=api;
})(typeof window!=='undefined'?window:globalThis);
