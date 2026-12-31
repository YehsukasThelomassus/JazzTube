'use strict';
const HOST = 'com.jazztube.studio';
let jobs = [];
let prefs = Jazz.prefs({});
let port = null;
let writing = Promise.resolve();
// Media URLs, buffers and abort controllers never enter extension storage.
const transfers = new Map();
let polling = false;
function finish(j, state, detail, file) {
  const local = transfers.get(j.id);
  if (local?.objectURL) URL.revokeObjectURL(local.objectURL);
  transfers.delete(j.id);
  Object.assign(j, {state, phase:state, percent:null, detail, file});
  save(); notify();
}
async function track(j) {
  if (!Number.isInteger(j.downloadId) || !Jazz.active.includes(j.state)) return;
  let item;
  try { [item] = await browser.downloads.search({id:j.downloadId}); } catch {}
  if (!Jazz.active.includes(j.state)) return;
  if (!item || (item.byExtensionId && item.byExtensionId !== browser.runtime.id) ||
      (item.startTime && Date.parse(item.startTime) < j.created - 5000)) {
    finish(j,'Interrupted','Check Firefox Downloads for this file.');
  } else if (item.state === 'complete') {
    if (item.fileSize === 0 || /^(text\/|application\/(?:json|xml))/i.test(item.mime || ''))
      finish(j,'Failed','The server did not return a video. Try Best MKV.');
    else finish(j,'Saved', j.quality + ' · Firefox · Show in folder',item.filename);
  } else if (item.state === 'interrupted') {
    if (j.state === 'Cancelling' || item.error === 'USER_CANCELED') finish(j,'Cancelled','Transfer stopped');
    else finish(j,'Failed','Firefox stopped the download (' + (item.error || 'network error') + '). Reload the video or try Best MKV.');
  } else if (j.state !== 'Cancelling') {
    const total = item.totalBytes;
    Object.assign(j,{phase:item.paused ? 'Paused' : 'Downloading',detail:j.quality + ' · Firefox',
      percent:total > 0 ? Math.min(99,100 * item.bytesReceived / total) : null});
    notify();
  }
}
async function monitor() {
  if (polling) return;
  polling = true;
  try {
    await Promise.all(jobs.filter(j => j.firefox).map(track));
  } finally {
    polling = false;
    if (jobs.some(j => j.firefox && Number.isInteger(j.downloadId) && Jazz.active.includes(j.state)))
      setTimeout(monitor,900);
  }
}
async function readTrack(part,controller,update) {
  const response = await fetch(part.url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
    cache:'no-store',signal:controller.signal});
  if (!response.ok || !response.body) throw new Error('YouTube declined a stream request.');
  const bytes = new Uint8Array(part.size);
  const reader = response.body.getReader();
  let total = 0;
  while (true) {
    const {value,done} = await reader.read();
    if (done) break;
    if (total + value.length > part.size) throw new Error('Unexpected stream size.');
    bytes.set(value,total); total += value.length; update(value.length);
  }
  if (total !== part.size) throw new Error('Incomplete stream.');
  return bytes;
}
async function startFirefox(j,source) {
  const controller = new AbortController();
  const local = {controller};
  transfers.set(j.id,local);
  try {
    let url = source.url;
    if (!url) {
      let received = 0, last = 0;
      const update = n => {
        received += n;
        if (Date.now() - last < 350) return;
        last = Date.now();
        j.percent = Math.min(99,100 * received / (source.video.size + source.audio.size));
        notify();
      };
      const [v,a] = await Promise.all([source.video,source.audio].map(p => readTrack(p,controller,update)));
      controller.signal.throwIfAborted();
      j.phase = 'Joining tracks'; notify();
      url = local.objectURL = URL.createObjectURL(JazzMP4.merge(v,a));
    }
    controller.signal.throwIfAborted();
    j.downloadId = await browser.downloads.download({url, filename:Jazz.filename(j.title,j.videoId,source.ext),
      conflictAction:'uniquify'});
    if (controller.signal.aborted) await browser.downloads.cancel(j.downloadId).catch(() => {});
    save(); monitor();
  } catch (e) {
    const cancelled = controller.signal.aborted || /cancel/i.test(e.message);
    controller.abort();
    finish(j,cancelled ? 'Cancelled' : 'Failed', cancelled ? 'Transfer stopped' :
      'Firefox could not save this stream. Refresh YouTube, choose a single file if available, or try Best MKV.');
  }
}

const loaded = browser.storage.local.get(['jobs','prefs']).then(data => {
  prefs = Jazz.prefs(data.prefs);
  jobs = (Array.isArray(data.jobs) ? data.jobs : []).slice(0,30);
  for (const j of jobs) if (Jazz.active.includes(j.state) && !(j.firefox && Number.isInteger(j.downloadId))) Object.assign(j, { state:'Interrupted', phase:'Interrupted', detail:'Firefox closed before this export finished.' });
  save(); notify(); monitor();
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
    const { target, audio, lanes } = j.spec;
    const engine = target ? j.spec.engine : 'auto';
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
  // Tabs opened before installation have no content script yet.
  if (!meta) {
    try {
      for (const file of ['common.js','youtube.js']) await browser.tabs.executeScript(tab.id,{file});
      meta = await browser.tabs.sendMessage(tab.id,{action:'context'});
    } catch { /* Navigation or missing site access. */ }
  }
  if (!meta || meta.videoId !== id) return null;
  const source = meta?.sources || {};
  const single = source.single, pair = source.pair;
  const valid = s => Number.isInteger(s?.height) && s.height > 0 && s.height <= 16384;
  const sized = s => s && Number.isSafeInteger(s.size) && s.size > 0 && Jazz.mediaURL(s.url);
  const sources = {};
  if (valid(single) && Jazz.mediaURL(single.url) && ['mp4','webm'].includes(single.ext))
    sources.single = {url:single.url, height:single.height, ext:single.ext};
  if (valid(pair) && sized(pair.video) && sized(pair.audio) && pair.video.size + pair.audio.size <= Jazz.limit)
    sources.pair = {video:pair.video, audio:pair.audio, height:pair.height, ext:'mp4'};
  return { tabId:tab.id, videoId:id, sources, title:meta?.title || tab.title?.replace(/ - YouTube$/, '') || 'YouTube video', channel:meta?.channel || '' };
}
async function handle(m, sender) {
  await loaded;
  if (m.action === 'openStudio' && sender.tab && sender.frameId === 0 && Jazz.videoId(sender.url)) {
    await browser.windows.create({ type:'popup', width:462, height:710, url:browser.runtime.getURL('studio.html') + '?tab=' + sender.tab.id });
    return;
  }
  if (sender.url?.split('?')[0] !== browser.runtime.getURL('studio.html')) return;
  if (m.action === 'state') {
    const video = await tabInfo(m.tabId);
    if (video) {
      for (const [key,{height,ext}] of Object.entries(video.sources)) video.sources[key] = {height,ext};
    }
    return {jobs,prefs,video};
  }
  if (m.action === 'check' || m.action === 'folder' || m.action === 'play') {
    const request = {action:m.action};
    if (m.action === 'play') {
      const job = jobs.find(j => j.id === m.id && j.state === 'Saved');
      if (job?.firefox || !job?.file) return {type:'error', detail:'This saved export is no longer in Activity.'};
      request.file = job.file;
    }
    try { return await browser.runtime.sendNativeMessage(HOST, request); }
    catch (error) {
      const reason = /not found|no such native|does not exist/i.test(error.message) ?
        'Firefox cannot find the companion for this account.' :
        /denied|forbidden|permission/i.test(error.message) ?
          'Firefox blocked native messaging. Check extension permissions or local policy.' :
          'The local processor did not respond. Run setup again and check its final message.';
      return {type:'error', detail:reason};
    }
  }
  if (m.action === 'prefs') { prefs = Jazz.prefs(m.prefs); await save(); return {ok:true}; }
  if (m.action === 'start') {
    const video = await tabInfo(m.tabId);
    if (!video || video.videoId !== m.videoId) throw new Error('The active video changed. Reopen JazzTube.');
    const spec = Jazz.prefs(m.prefs);
    const firefox = m.route === 'single' || m.route === 'pair';
    const source = firefox && video.sources[m.route];
    if (firefox && (!source || spec.target || spec.best || spec.audio !== 'original' || m.height !== source.height))
      throw new Error('The available streams changed. Reopen JazzTube.');
    if (firefox && !source.url && jobs.some(j => j.pair && Jazz.active.includes(j.state)))
      throw new Error('Let the current Firefox merge finish first.');
    if (jobs.some(j => Jazz.active.includes(j.state) && j.videoId === video.videoId && !!j.firefox === firefox && j.spec.target === spec.target && j.spec.audio === spec.audio && j.spec.engine === spec.engine))
      throw new Error('This export is already in Activity.');
    if (jobs.filter(j => Jazz.active.includes(j.state)).length >= 8) throw new Error('The queue is full. Let an export finish.');
    const j = { id:crypto.randomUUID(), videoId:video.videoId, title:video.title, spec, state:'Queued', phase:'Queued', created:Date.now(), detail:'Waiting for the current export' };
    if (firefox) Object.assign(j,{firefox:true,pair:!source.url,quality:source.height+'p '+source.ext.toUpperCase(),
      state:'Working',phase:'Downloading',detail:source.url ? 'Firefox' : 'Fetching video and audio'});
    jobs.unshift(j);
    // Keep every active job and the most recent finished exports.
    const history = jobs.filter(x => !Jazz.active.includes(x.state)).slice(0,20);
    jobs = jobs.filter(x => Jazz.active.includes(x.state) || history.includes(x));
    notify();
    if (firefox) { save(); void startFirefox(j,source); }
    else pump();
    return {ok:true};
  }
  if (m.action === 'cancel') {
    const j = jobs.find(x => x.id === m.id);
    if (j?.firefox && Jazz.active.includes(j.state)) {
      if (Number.isInteger(j.downloadId)) {
        await browser.downloads.cancel(j.downloadId);
      } else transfers.get(j.id)?.controller.abort();
      if (Jazz.active.includes(j.state)) j.state = j.phase = 'Cancelling';
    } else if (j?.state === 'Queued') Object.assign(j, {state:'Cancelled', phase:'Cancelled', detail:'Removed from queue'});
    else if (j && ['Starting','Working'].includes(j.state) && port) {
      j.state = 'Cancelling'; j.phase = 'Cancelling'; port.postMessage({action:'cancel'});
    }
    await save(); notify();
  }
  if (m.action === 'clear') { jobs = jobs.filter(j => Jazz.active.includes(j.state)); await save(); notify(); }
}
browser.runtime.onMessage.addListener((m, sender) => m?.action ? handle(m, sender) : undefined);

