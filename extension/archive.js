'use strict';
const $=id=>document.getElementById(id), A=Preservation;
const note=message=>$('notice').textContent=message;
const key=id=>'record:'+id;
let data=new Map(), active=null, url=null, verified=null, changed=false, epoch=0;
function download(name,blob) {
  const a=document.createElement('a'), link=URL.createObjectURL(blob);
  a.href=link; a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(link),60000);
}
function details() {
  const next={id:$('id').value.trim(),title:A.text($('name').value),copies:$('copies').value===''?null:$('copies').valueAsNumber,
    seeds:$('seeds').value===''?null:$('seeds').valueAsNumber,seen:changed?Date.now():active?.seen,
    only:$('only').checked,recent:$('recent').checked,watch:$('watch').checked};
  if(active?.reference)next.reference=active.reference;
  return next;
}
function update(){
  const r=details(), status=A.assess(r);
  $('priority').textContent=status.label;
  $('advice').textContent=status.reason+(status.alert?' Low seed count. Verify the observation and contact another custodian before stopping.':'');
  $('observed').textContent=r.seeds===null?'No peer observation.':status.seeds===null?'Stale count. Check it again.':'Observed '+new Date(r.seen).toLocaleString();
}
function render(){
  const list=$('list');list.replaceChildren();
  const q=$('search').value.toLowerCase();
  const rank=r=>{const s=A.assess(r);return s.alert?4:s.urgency??1};
  for(const entry of [...data.values()].filter(r=>r.title.toLowerCase().includes(q)||r.id.toLowerCase().includes(q)).sort((a,b)=>rank(b)-rank(a)||a.title.localeCompare(b.title))){
    const b=document.createElement('button'),sub=document.createElement('small'),s=A.assess(entry);
    b.textContent=entry.title;
    sub.textContent=(s.alert?'Low seeds · ':'')+s.label+' · '+(entry.copies??'?')+' copies';
    b.append(sub);b.onclick=()=>load(entry);list.append(b);
  }
  if(!list.children.length)list.textContent=q?'No matches.':'Save a record to start your collection.';
}
function resetVerification(){
  epoch++;verified=null;$('result').textContent='';$('bind').hidden=true;$('next').textContent='';
  $('rights').checked=false;$('torrent').disabled=true;$('verify').disabled=false;
}
function load(r={}){
  active=data.get(r.id)||null;changed=false;resetVerification();note('');
  $('files').open=false;$('media').value='';$('player').hidden=true;
  $('player').removeAttribute('src');$('player').load();
  if(url){URL.revokeObjectURL(url);url=null}
  $('name').value=r.title||'';$('id').value=r.id||'';$('id').readOnly=!!active;
  for(const k of ['copies','seeds'])$(k).value=r[k]??'';
  for(const k of ['only','recent','watch'])$(k).checked=!!r[k];
  $('editing').textContent=active?'Record details':'New record';$('remove').hidden=!active;
  render();update();
}
async function save(r){
  if(!A.valid(r.id)||!r.title)throw Error('Enter a title and an 11-character video ID.');
  const id=key(r.id),prior=(await browser.storage.local.get(id))[id];
  if(JSON.stringify(prior??null)!==JSON.stringify(active))throw Error('Record already exists or changed. Reload this page before editing.');
  if(!prior&&data.size>=500)throw Error('Collection full. Export a copy first.');
  await browser.storage.local.set({[id]:r});active=r;data.set(r.id,r);changed=false;
  $('remove').hidden=false;$('id').readOnly=true;$('editing').textContent='Record details';render();update();note('Saved on this device.');
}
const guard=fn=>async e=>{try{await fn(e)}catch(err){note(err.message||'Could not finish the action.')}};
$('record').onsubmit=guard(async e=>{e.preventDefault();await save(details())});
$('seeds').oninput=()=>{changed=true};$('record').oninput=update;
$('new').onclick=()=>load();$('search').oninput=render;
$('remove').onclick=guard(async()=>{
  if(!active||!confirm('Remove this local record and its fingerprint? Media files are unchanged.'))return;
  await browser.storage.local.remove(key(active.id));data.delete(active.id);load();note('Record removed.');
});
$('export').onclick=()=>download('JazzTube-catalogue.json',new Blob([JSON.stringify({schema:1,records:A.catalogue({schema:1,records:[...data.values()]})},null,2)],{type:'application/json'}));
$('import').onchange=guard(async()=>{
  const f=$('import').files[0];if(!f)return;
  if(f.size>1000000)throw Error('Choose a catalogue smaller than 1 MB.');
  const records=A.catalogue(JSON.parse(await f.text())).filter(r=>!data.has(r.id));
  if(records.length+data.size>500)throw Error('This would exceed 500 records.');
  if(!records.length||!confirm('Add '+records.length+' new local records? Review their claims before relying on them.'))return;
  await browser.storage.local.set(Object.fromEntries(records.map(r=>[key(r.id),r])));
  records.forEach(r=>data.set(r.id,r));render();note('Added '+records.length+' records. No files or permissions imported.');
});
$('media').onchange=()=>{
  resetVerification();if(url)URL.revokeObjectURL(url);
  const f=$('media').files[0];$('player').hidden=!f;
  if(f){url=URL.createObjectURL(f);$('player').src=url}
};
$('verify').onclick=guard(async()=>{
  if(!active)throw Error('Save this record before verifying a copy.');
  resetVerification();const run=epoch;$('verify').disabled=true;
  try{
    const v=await A.fingerprint($('media').files[0],active.id,n=>{
      if(run!==epoch)throw Error('Selection changed.');
      $('result').textContent='Checking locally · '+n+'%';
    });
    if(run!==epoch)return;
    const match=active.reference?.root===v.root;
    verified=v;
    $('result').textContent=(match?'Matches your reference.':active.reference?'Different file. Your reference has not changed.':'Ready to register this file.')+' SHA-256 piece manifest · '+v.root;
    $('bind').hidden=!!active.reference;
    $('torrent').disabled=true;
  }finally{if(run===epoch)$('verify').disabled=false}
});
$('bind').onclick=guard(async()=>{
  if(!verified||active.reference)return;
  const {root,hash,chunk,bytes}=verified;
  await save({...active,reference:{root,hash,chunk,bytes}});
  $('bind').hidden=true;$('result').textContent='Reference registered. Select another copy to compare it.';
});
function canShare(){return !!(verified&&active?.reference?.root===verified.root&&active.reference.hash===verified.hash&&$('rights').checked)}
$('rights').onchange=()=>{$('torrent').disabled=!canShare()};
$('torrent').onclick=()=>{
  if(!canShare())return;
  download(verified.name+'.torrent',verified.torrent);
  $('next').textContent='Saved metadata for '+verified.name+'. No media uploaded. Point your client to the matching file before starting.';
};
$('poll').onclick=guard(async()=>{
  if(!active?.reference)throw Error('Register a matching local video first.');
  const target=active;
  if(!await browser.permissions.request({permissions:['nativeMessaging']}))throw Error('No access requested beyond the local companion.');
  const msg=await browser.runtime.sendNativeMessage('com.jazztube.studio',{action:'availability',hash:target.reference.hash});
  if(active!==target)return;
  if(msg?.type!=='availability'||A.number(msg.complete)===null)throw Error('Count unavailable. Keep authentication enabled and enter a manual observation instead.');
  $('seeds').value=msg.complete;changed=true;update();note('Check the new count, then save the record.');
});
guard(async()=>{
  const all=await browser.storage.local.get(null);
  for(const [k,r] of Object.entries(all))if(k.startsWith('record:')&&A.valid(r?.id)&&k===key(r.id)&&A.text(r.title))data.set(r.id,r);
  const p=new URLSearchParams(location.hash.slice(1)),id=p.get('id');
  load(data.get(id)||(A.valid(id)?{id,title:A.text(p.get('title'))}:{}));
  history.replaceState(null,'',location.pathname);
})();
