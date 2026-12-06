'use strict';
const $ = id => document.getElementById(id);
const call = (action, data = {}) => browser.runtime.sendMessage({action, ...data});
const tabParam = new URLSearchParams(location.search).get('tab');
const tabId = tabParam && /^\d+$/.test(tabParam) ? Number(tabParam) : undefined;
let video = null, prefs = Jazz.prefs({}), jobs = [], connection = 'checking', sending = false;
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
  if (which === 'help') prepareKit();
  for (const id of ['export','activity','help']) {
    $(id + 'View').hidden = id !== which;
    if (id === which) $(id + 'Tab').setAttribute('aria-current','page');
    else $(id + 'Tab').removeAttribute('aria-current');
  }
}
function drawPrefs() {
  const scale = Boolean(prefs.target);
  $('original').setAttribute('aria-pressed', String(!scale));
  $('upscale').setAttribute('aria-pressed', String(scale));
  $('targetRow').hidden = !scale;
  $('target').value = prefs.target || prefs.lastTarget;
  for (const key of ['lanes','audio','engine']) $(key).value = prefs[key];
  $('videoHint').textContent = scale ? 'Upscale smaller sources and preserve the aspect ratio.' : 'Best available streams, with no re-encoding.';
  $('audioNote').textContent = prefs.audio === 'flac' ? 'Stream copy + optional 96 kHz FLAC track' : 'Stream copy · always included';
  $('start').disabled = sending || connection === 'checking' || (connection === 'ready' && !video);
  $('start').querySelector('span').textContent = connection === 'error' ? 'Set up companion' : scale ? 'Download & upscale' : 'Download video';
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
  play.onclick = () => openItem('play', j.id);
  title.append(label, play);
  const bar = document.createElement('progress'); bar.max = 100;
  top.append(phase,stop); row.append(top,title,bar,detail,file);
  return { row,phase,stop,label,play,bar,detail,file };
}
function drawJobs() {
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
    n.play.setAttribute('aria-label', 'Play ' + j.title + ' in your default media player');
    n.play.title = 'Open in default media player';
    n.stop.hidden = !busy || j.state === 'Cancelling';
    n.stop.setAttribute('aria-label','Cancel ' + j.title);
    n.bar.hidden = !busy; n.bar.setAttribute('aria-label',j.phase);
    if (typeof j.percent === 'number') n.bar.value = j.percent;
    else n.bar.removeAttribute('value');
    n.detail.textContent = j.detail || ''; n.file.hidden = !j.file;
    if (j.file) n.file.textContent = j.file.split(/[\\/]/).pop();
  });
}
async function check() {
  connection = 'checking'; $('recheck').disabled = true;
  $('connection').dataset.state = connection; $('connection').lastElementChild.textContent = 'Checking'; drawPrefs();
  let r;
  try { r = await call('check'); } catch (e) { r = {detail:e.message}; }
  connection = r?.type === 'ready' ? 'ready' : 'error';
  $('connection').dataset.state = connection;
  $('connection').lastElementChild.textContent = connection === 'ready' ? 'Connected' : 'Setup needed';
  $('helpState').textContent = connection === 'ready' ? 'Connected. Files save to ' + r.output + '.' : r?.detail || 'Run the companion installer and reconnect.';
  legacyCompanion = connection === 'ready' && !r.desktopOpen;
  if (r?.output) $('destination').textContent = r.output;
  $('recheck').disabled = false; drawPrefs();
}
for (const tab of ['export','activity','help']) $(tab + 'Tab').onclick = () => view(tab);
$('connection').onclick = () => view('help');
$('original').onclick = () => settings({target:0});
$('upscale').onclick = () => settings({target:prefs.lastTarget});
$('target').onchange = e => settings({target:Number(e.target.value),lastTarget:Number(e.target.value)});
$('lanes').onchange = e => settings({lanes:Number(e.target.value)});
$('audio').onchange = e => settings({audio:e.target.value});
$('engine').onchange = e => settings({engine:e.target.value});
$('recheck').onclick = () => check().catch(warn);
$('clear').onclick = () => call('clear').catch(warn);
async function openItem(action, id) {
  $('alert').hidden = true;
  try {
    if (legacyCompanion) throw new Error('Open Setup and reinstall the bundled companion to enable folder and player opening. Then check the connection again.');
    const reply = await call(action, {id});
    if (reply?.type !== 'opened') throw new Error(reply?.detail || 'Could not open this item.');
  } catch (error) { warn(error); }
}
$('folder').onclick = () => openItem('folder');
$('start').onclick = async () => {
  if (connection !== 'ready') { view('help'); return; }
  if (!video || sending) return;
  sending = true; drawPrefs();
  try { await call('start',{tabId:video.tabId,videoId:video.videoId,prefs}); view('activity'); }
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
    $('videoTitle').textContent = video.title;
    $('creator').textContent = video.channel || 'YouTube';
    $('sourceLabel').textContent = 'CURRENT VIDEO';
  }
  drawJobs(); drawPrefs();
  if (!video && jobs.some(j => Jazz.active.includes(j.state))) view('activity');
  await check();
}
init().catch(warn);

