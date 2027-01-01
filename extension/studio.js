'use strict';
const $ = id => document.getElementById(id);
const call = (action, data = {}) => browser.runtime.sendMessage({action, ...data});
const tabParam = new URLSearchParams(location.search).get('tab');
const tabId = tabParam && /^\d+$/.test(tabParam) ? Number(tabParam) : undefined;
let video = null, prefs = Jazz.prefs({}), jobs = [], connection = 'idle', sending = false, nativeInfo = null;
let legacyCompanion = false;
let kitPending = false;
async function prepareKit() {
  const link = $('companionKit');
  if (kitPending || link.hasAttribute('href')) return;
  kitPending = true;
  try {
    const response = await fetch(browser.runtime.getURL('setup/JazzTube-Companion.zip'));
    if (!response.ok) throw new Error('Could not read the bundled companion. Reopen JazzTube and try again.');
    const bytes = await response.arrayBuffer();
    link.href = URL.createObjectURL(new Blob([bytes], {type:'application/zip'}));
    link.textContent = 'Download companion ZIP';
  } catch (error) { warn(error); }
  finally { kitPending = false; }
}
function warn(error) { $('alert').textContent = error.message || String(error); $('alert').hidden = false; }
function view(which) {
  $('alert').hidden = true;
  if (which === 'help' && $('setup').open) prepareKit();
  for (const id of ['export','activity','help']) {
    $(id + 'View').hidden = id !== which;
    if (id === which) $(id + 'Tab').setAttribute('aria-current','page');
    else $(id + 'Tab').removeAttribute('aria-current');
  }
}
function route() {
  if (prefs.target || prefs.best || prefs.audio === 'flac') return 'native';
  return $('quality').value || 'native';
}
function drawPrefs() {
  const scale = Boolean(prefs.target), native = route() === 'native';
  const fallback = !scale && !prefs.best && prefs.audio === 'original' && native;
  const source = video?.sources[route()];
  $('original').setAttribute('aria-pressed', String(!scale && !prefs.best));
  $('best').setAttribute('aria-pressed', String(!scale && prefs.best));
  $('upscale').setAttribute('aria-pressed', String(scale));
  $('targetRow').hidden = !scale;
  $('target').value = prefs.target || prefs.lastTarget;
  $('qualityRow').hidden = native || $('quality').options.length < 2;
  for (const key of ['lanes','audio','engine']) $(key).value = prefs[key];
  for (const key of ['lanes','engine']) {
    $(key).hidden = key === 'engine' ? !scale : !native;
    $(key).labels[0].hidden = $(key).hidden;
  }
  $('format').textContent = !video ? 'Auto' : native ? 'MKV' : source.height + 'p · ' + source.ext.toUpperCase();
  $('videoHint').textContent = !video ? 'Open a video or Short to get started.' :
    scale ? 'Fit smaller videos to the target size. Requires the local companion.' :
    prefs.audio === 'flac' ? 'The local companion adds a FLAC track to the best available MKV.' :
    prefs.best ? 'The local companion combines the best available streams without re-encoding.' :
    fallback ? 'No compatible Firefox file found. Try reloading YouTube or use the companion for this video.' :
    route() === 'pair' ? 'Firefox joins two tracks locally, without re-encoding. No companion needed.' :
    'Save a single file in Firefox. Best MKV may offer higher quality.';
  $('audioNote').textContent = prefs.audio === 'flac' ? 'Stream copy + optional 96 kHz FLAC track' : 'Stream copy · always included';
  $('quick').hidden = !video || !native || !$('quality').options.length;
  $('connection').dataset.state = !native || !video ? 'ready' : connection;
  $('connection').lastElementChild.textContent = !native || !video ? 'Firefox' :
    ({checking:'Checking',ready:'Connected',error:'Setup',idle:'Companion'})[connection];
  $('destination').textContent = native && nativeInfo?.output ? nativeInfo.output : native && video ? 'Downloads / JazzTube' : 'Firefox downloads / JazzTube';
  $('privacyNote').textContent = !video ? '' : native ?
    'Your local companion requests this video from YouTube. Processing stays on this device.' :
    route() === 'pair' ? 'Firefox needs download access and access to YouTube’s media host to join these tracks.' :
    'Firefox saves this video directly from YouTube’s media host.';
  $('start').disabled = sending || connection === 'checking' || !video;
  $('start').querySelector('span').textContent = sending ? 'Starting…' : !video ? 'Download video' :
    !native ? 'Download ' + source.height + 'p in Firefox' :
    connection === 'error' ? 'Set up companion' : scale ? 'Download & upscale' : 'Download best MKV';
}
function settings(changes) {
  prefs = Jazz.prefs({...prefs,...changes});
  drawPrefs();
  call('prefs',{prefs}).catch(warn);
}
function element(tag, value) { const el = document.createElement(tag); el.textContent = value; return el; }
const rows = new Map();
function jobRow(j) {
  const row = element('article',''); row.className = 'job';
  const top = element('div',''); top.className = 'jobTop';
  const phase = element('b',''), stop = element('button','Cancel');
  stop.onclick = () => call('cancel',{id:j.id}).catch(warn);
  const title = element('h3',''), detail = element('p',''), file = element('small','');
  const label = element('span',''), play = element('button','');
  play.className = 'playTitle';
  play.onclick = () => {
    if (j.firefox) permit('single').then(() => browser.downloads.show(j.downloadId))
      .catch(() => warn('Check Firefox Downloads for this file.'));
    else openItem('play', j.id);
  };
  title.append(label, play);
  const bar = document.createElement('progress'); bar.max = 100;
  top.append(phase,stop); row.append(top,title,bar,detail,file);
  return { row,phase,stop,label,play,bar,detail,file };
}
function drawJobs() {
  $('folder').hidden = !jobs.some(j => !j.firefox && j.state === 'Saved');
  const active = jobs.filter(j => Jazz.active.includes(j.state)).length;
  $('count').hidden = !active; $('count').textContent = active;
  const list = $('list');
  for (const [id, nodes] of rows) {
    if (!jobs.some(j => j.id === id)) { nodes.row.remove(); rows.delete(id); }
  }
  $('clear').hidden = !jobs.some(j => !Jazz.active.includes(j.state));
  if (!jobs.length) {
    if (!list.querySelector('.empty')) {
      const box = document.createElement('div'); box.className = 'empty';
      box.append(element('strong','No exports yet'),element('p','Downloads and processing progress will appear here.'));
      list.append(box);
    }
    return;
  }
  list.querySelector('.empty')?.remove();
  jobs.forEach((j,index) => {
    if (!rows.has(j.id)) rows.set(j.id,jobRow(j));
    const n = rows.get(j.id);
    if (list.children[index] !== n.row) list.insertBefore(n.row,list.children[index] || null);
    const busy = Jazz.active.includes(j.state);
    const percent = typeof j.percent === 'number' ? ' · ' + Math.floor(j.percent) + '%' : '';
    n.phase.textContent = j.phase + percent; n.label.textContent = j.title;
    const playable = j.state === 'Saved' && Boolean(j.file);
    n.play.hidden = !playable; n.label.hidden = playable;
    n.play.textContent = j.title;
    n.play.title = j.firefox ? 'Show in folder' : 'Open in default media player';
    n.play.setAttribute('aria-label', n.play.title + ' · ' + j.title);
    n.stop.hidden = !busy || j.state === 'Cancelling';
    n.stop.setAttribute('aria-label','Cancel ' + j.title);
    n.bar.hidden = !busy; n.bar.setAttribute('aria-label',j.phase);
    if (typeof j.percent === 'number') n.bar.value = j.percent;
    else n.bar.removeAttribute('value');
    n.detail.textContent = j.detail || ''; n.file.hidden = !j.file;
    if (j.file) n.file.textContent = j.file.split(/[\\/]/).pop();
  });
}
async function permit(method) {
  const p = { permissions:[method === 'native' ? 'nativeMessaging' : 'downloads'] };
  if (method === 'pair') p.origins = ['https://*.googlevideo.com/*'];
  if (!await browser.permissions.request(p)) throw new Error('Permission declined. No download started.');
}
async function check() {
  connection = 'checking'; $('recheck').disabled = true; drawPrefs();
  let r;
  try { r = await call('check'); } catch (e) { r = {detail:e.message}; }
  connection = r?.type === 'ready' ? 'ready' : 'error';
  nativeInfo = connection === 'ready' ? r : null;
  legacyCompanion = nativeInfo && !r.desktopOpen;
  $('helpState').textContent = nativeInfo ? 'Connected. Files save to ' + r.output + '.' : r?.detail || 'Run the companion installer and reconnect.';
  $('setup').open = !nativeInfo;
  $('recheck').disabled = false; drawPrefs();
  return nativeInfo;
}
$('setup').ontoggle = () => { if ($('setup').open) prepareKit(); };
for (const tab of ['export','activity','help']) $(tab + 'Tab').onclick = () => view(tab);
$('connection').onclick = () => view('help');
$('quality').onchange = drawPrefs;
$('original').onclick = () => settings({target:0,best:false,audio:'original'});
$('best').onclick = () => settings({target:0,best:true});
$('quick').onclick = () => { $('original').click(); view('export'); };
$('upscale').onclick = () => settings({target:prefs.lastTarget});
$('target').onchange = e => settings({target:Number(e.target.value),lastTarget:Number(e.target.value)});
$('lanes').onchange = e => settings({lanes:Number(e.target.value)});
$('audio').onchange = e => settings({audio:e.target.value});
$('engine').onchange = e => settings({engine:e.target.value});
$('recheck').onclick = () => permit('native').then(check).then(ready => {
  if (ready && video && route() === 'native') view('export');
}).catch(warn);
$('clear').onclick = () => call('clear').catch(warn);
async function openItem(action, id) {
  $('alert').hidden = true;
  try {
    await permit('native');
    if (legacyCompanion) throw new Error('Open Setup and reinstall the bundled companion to enable folder and player opening. Then check the connection again.');
    const reply = await call(action, {id});
    if (reply?.type !== 'opened') throw new Error(reply?.detail || 'Could not open this item.');
  } catch (error) { warn(error); }
}
$('folder').onclick = () => openItem('folder');
$('start').onclick = async () => {
  if (!video || sending) return;
  const method = route(), selected = prefs;
  sending = true; $('alert').hidden = true; drawPrefs();
  try {
    await permit(method);
    if (method === 'native') {
      const info = await check();
      if (!info) { view('help'); return; }
      if (selected.target && selected.engine === 'artcnn' && !info.artcnn) {
        $('helpState').textContent = 'ArtCNN requires the new companion. Update it here, or choose Auto to keep using your existing version.';
        $('setup').open = true; view('help'); return;
      }
    }
    await call('start',{tabId:video.tabId,videoId:video.videoId,prefs:selected,route:method,height:video.sources[method]?.height});
    view('activity');
  }
  catch(e) { warn(e); }
  finally { sending = false; drawPrefs(); }
};
browser.runtime.onMessage.addListener(m => {
  if (m?.event === 'studioUpdate') { jobs = m.jobs; drawJobs(); }
});
async function init() {
  const result = await call('state',{tabId});
  jobs = result.jobs; prefs = result.prefs; video = result.video;
  if (video) {
    for (const method of ['single','pair']) {
      const opt = video.sources[method];
      if (opt) $('quality').add(new Option(opt.height + 'p · ' + (method === 'single' ? 'Single file' : 'Join tracks'),method));
    }
    $('videoTitle').textContent = video.title;
    $('creator').textContent = video.channel || 'YouTube';
    $('sourceLabel').textContent = 'CURRENT VIDEO';
  }
  drawJobs(); drawPrefs();
  if (!video && jobs.some(j => Jazz.active.includes(j.state))) view('activity');
}
function archive() {
  const params=video?new URLSearchParams({id:video.videoId,title:Preservation.text(video.title)}).toString():'';
  browser.tabs.create({url:browser.runtime.getURL('archive.html')+'#'+params}).catch(warn);
}
$('archiveTab').onclick=archive;
$('risk').onclick=archive;
async function checkArchive(){
  if(!video||!Preservation.valid(video.videoId))return;
  const key='record:'+video.videoId;
  const r=(await browser.storage.local.get(key))[key];
  if(!r)return;
  const s=Preservation.assess(r);
  $('risk').hidden=false;
  $('risk').textContent=(s.alert?'Low seeds · ':'')+s.label+' · '+(r.copies??'?')+' copies · '+(s.seeds??'?')+' peers ↗';
}
init().then(checkArchive).catch(warn);
