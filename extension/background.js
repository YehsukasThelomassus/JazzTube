'use strict';
const HOST = 'com.jazztube.studio';
let jobs = [];
let prefs = Jazz.prefs({});
let port = null;
let writing = Promise.resolve();
const loaded = browser.storage.local.get(['jobs','prefs']).then(data => {
  prefs = Jazz.prefs(data.prefs);
  jobs = (Array.isArray(data.jobs) ? data.jobs : []).slice(0,30);
  for (const j of jobs) if (Jazz.active.includes(j.state)) Object.assign(j, { state:'Interrupted', phase:'Interrupted', detail:'Firefox closed before this export finished.' });
  save();
});
function save() {
  const snapshot = structuredClone({ jobs, prefs });
  writing = writing.catch(() => {}).then(() => browser.storage.local.set(snapshot));
  return writing;
}
function notify() {
  browser.runtime.sendMessage({ event:'studioUpdate', jobs }).catch(() => {});
  const n = jobs.filter(j => Jazz.active.includes(j.state)).length;
  browser.browserAction.setBadgeText({text:n ? String(n) : ''}).catch(() => {});
}
function pump() {
  if (port) return;
  const j = jobs.findLast(job => job.state === 'Queued');
  if (!j) return;
  j.state = 'Starting'; j.phase = 'Connecting';
  save(); notify();
  let current;
  let ended = false;
  const end = (state, data = {}) => {
    if (ended) return;
    ended = true;
    Object.assign(j, { state, phase:state, percent:null, ...data });
    port = null;
    current?.disconnect();
    save(); notify(); pump();
  };
  try {
    current = browser.runtime.connectNative(HOST);
    port = current;
    current.onMessage.addListener(m => {
      if (ended) return;
      if (m.type === 'progress') {
        if (j.state === 'Cancelling') return;
        Object.assign(j, { state:'Working', phase:m.phase, detail:m.detail || '', percent:m.percent ?? null });
        if (m.title) j.title = m.title;
        notify();
      } else if (m.type === 'done') end('Saved', { title:m.title, file:m.file, detail:m.detail });
      else if (m.type === 'cancelled') end('Cancelled', { detail:'Transfer stopped' });
      else if (m.type === 'error') end('Failed', { detail:m.detail });
    });
    current.onDisconnect.addListener(() => end('Failed', { detail:current.error?.message || 'The companion disconnected.' }));
    const { target, engine, audio, lanes } = j.spec;
    current.postMessage({ action:'start', videoId:j.videoId, target, engine, audio, lanes });
  } catch (e) { end('Failed', { detail:e.message }); }
}
async function tabInfo(tabId) {
  let tab;
  try { tab = Number.isInteger(tabId) ? await browser.tabs.get(tabId) : (await browser.tabs.query({ active:true, currentWindow:true }))[0]; }
  catch { return null; }
  const id = Jazz.videoId(tab?.url);
  if (!id) return null;
  let meta;
  try { meta = await browser.tabs.sendMessage(tab.id, {action:'context'}); } catch {}
  if (meta && meta.videoId !== id) return null;
  return { tabId:tab.id, videoId:id, title:meta?.title || tab.title?.replace(/ - YouTube$/, '') || 'YouTube video', channel:meta?.channel || '' };
}
async function handle(m, sender) {
  await loaded;
  if (m.action === 'openStudio' && sender.tab && sender.frameId === 0 && Jazz.videoId(sender.url)) {
    await browser.windows.create({ type:'popup', width:462, height:710, url:browser.runtime.getURL('studio.html') + '?tab=' + sender.tab.id });
    return;
  }
  if (sender.url?.split('?')[0] !== browser.runtime.getURL('studio.html')) return;
  if (m.action === 'state') return { jobs, prefs, video:await tabInfo(m.tabId) };
  if (m.action === 'check' || m.action === 'folder' || m.action === 'play') {
    const request = {action:m.action};
    if (m.action === 'play') {
      const job = jobs.find(j => j.id === m.id && j.state === 'Saved');
      if (!job?.file) return {type:'error', detail:'This saved export is no longer in Activity.'};
      request.file = job.file;
    }
    try { return await browser.runtime.sendNativeMessage(HOST, request); }
    catch { return {type:'error', detail:'Install the JazzTube companion, then check the connection again.'}; }
  }
  if (m.action === 'prefs') { prefs = Jazz.prefs(m.prefs); await save(); return {ok:true}; }
  if (m.action === 'start') {
    const video = await tabInfo(m.tabId);
    if (!video || video.videoId !== m.videoId) throw new Error('The active video changed. Reopen JazzTube.');
    const spec = Jazz.prefs(m.prefs);
    if (jobs.some(j => Jazz.active.includes(j.state) && j.videoId === video.videoId && j.spec.target === spec.target && j.spec.audio === spec.audio && j.spec.engine === spec.engine))
      throw new Error('This export is already in Activity.');
    if (jobs.filter(j => Jazz.active.includes(j.state)).length >= 8) throw new Error('The queue is full. Let an export finish.');
    const j = { id:crypto.randomUUID(), videoId:video.videoId, title:video.title, spec, state:'Queued', phase:'Queued', created:Date.now(), detail:'Waiting for the current export' };
    jobs.unshift(j);
    // Keep every active job and the most recent finished exports.
    const history = jobs.filter(x => !Jazz.active.includes(x.state)).slice(0,20);
    jobs = jobs.filter(x => Jazz.active.includes(x.state) || history.includes(x));
    await save(); notify(); pump(); return {ok:true};
  }
  if (m.action === 'cancel') {
    const j = jobs.find(x => x.id === m.id);
    if (j?.state === 'Queued') Object.assign(j, {state:'Cancelled', phase:'Cancelled', detail:'Removed from queue'});
    else if (j && ['Starting','Working'].includes(j.state) && port) {
      j.state = 'Cancelling'; j.phase = 'Cancelling'; port.postMessage({action:'cancel'});
    }
    await save(); notify();
  }
  if (m.action === 'clear') { jobs = jobs.filter(j => Jazz.active.includes(j.state)); await save(); notify(); }
}
browser.runtime.onMessage.addListener((m, sender) => m?.action ? handle(m, sender) : undefined);

