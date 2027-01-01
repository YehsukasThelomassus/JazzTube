'use strict';
// Archive logic is intentionally independent from the export queue and the network.
globalThis.Preservation = (() => {
  const valid = id => typeof id === 'string' && /^[\w-]{11}$/.test(id);
  const number = n => Number.isInteger(n) && n >= 0 && n <= 10000000 ? n : null;
  const text = s => typeof s === 'string' ? s.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,170) : '';
  function assess(r, now=Date.now()) {
    const copies=number(r.copies);
    const seeds=r.seen<=now && now-r.seen<86400000 ? number(r.seeds) : null;
    const urgency=copies===null ? null : Math.min(2,(copies<2?2:copies===2||r.only?1:0)+(r.recent?1:0));
    const label=urgency===null?'Check holdings':['Routine review','Check copies','At risk'][urgency];
    return {label,urgency,seeds,alert:Boolean(r.watch && seeds!==null && seeds<=1),
      reason:copies===null?'How many independent copies exist?':copies<2?'Find a second independent custodian.':copies===2?'Look for another verified copy.':'Test a restore with the custodians.'};
  }
  // Imported catalogues cannot grant rights, start monitoring or contain paths.
  function catalogue(data) {
    if(data?.schema!==1 || !Array.isArray(data.records) || data.records.length>500) throw Error('Choose a JazzTube catalogue with up to 500 records.');
    const seen=new Set();
    return data.records.map(r=>{
      if(!valid(r?.id)||!text(r.title)||seen.has(r.id)||(r.copies!==null&&number(r.copies)===null)) throw Error('Invalid or duplicate catalogue entry.');
      seen.add(r.id);
      return {id:r.id,title:text(r.title),copies:r.copies,only:r.only===true,recent:r.recent===true};
    });
  }
  const hex = a=>Array.from(new Uint8Array(a),v=>v.toString(16).padStart(2,'0')).join('');
  async function fingerprint(file,id,progress=()=>{}) {
    if(!valid(id)||!file?.size||file.size>128*1024**3)throw Error('Choose a video up to 128 GiB.');
    const ext=/\.(mp4|mkv|webm|mov|m4v|ogv)$/i.exec(file.name)?.[1]?.toLowerCase();
    if(!ext) throw Error('Choose an MP4, MKV, WebM, MOV, M4V or OGV file.');
    const name='performance-'+id+'.'+ext;
    const size=2**21, count=Math.ceil(file.size/size);
    const pieces=new Uint8Array(count*20), checks=new Uint8Array(count*32);
    for(let i=0;i<count;i++){
      const data=await file.slice(i*size,(i+1)*size).arrayBuffer();
      if(data.byteLength!==Math.min(size,file.size-i*size)) throw Error('Incomplete file. Select it again.');
      // BitTorrent v1 requires SHA-1. A separate SHA-256 piece manifest checks local copies.
      pieces.set(new Uint8Array(await crypto.subtle.digest('SHA-1',data)),20*i);
      checks.set(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),32*i);
      progress(Math.round(100*(i+1)/count));
    }
    const root=hex(await crypto.subtle.digest('SHA-256',checks));
    const info=new Blob(['d6:lengthi'+file.size+'e4:name'+name.length+':'+name+'12:piece lengthi'+size+'e6:pieces'+pieces.length+':',pieces,'e']);
    const hash=hex(await crypto.subtle.digest('SHA-1',await info.arrayBuffer()));
    return {root,hash,name,bytes:file.size,chunk:size,torrent:new Blob(['d4:info',info,'e'],{type:'application/x-bittorrent'})};
  }
  return Object.freeze({valid,number,text,assess,catalogue,fingerprint});
})();
