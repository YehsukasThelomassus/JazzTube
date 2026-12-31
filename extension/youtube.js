'use strict';
(() => {
  if (globalThis.jazzTubeMounted) return;
  globalThis.jazzTubeMounted = true;
  let host;
  let scheduled = false;
  function sources(id) {
    // Firefox Xrays hide page-defined player properties. Copy only validated
    // primitives out of each response. Never inject or evaluate player code.
    const readers = [
      () => document.querySelector('#movie_player')?.wrappedJSObject?.getPlayerResponse?.(),
      () => window.wrappedJSObject?.ytInitialPlayerResponse
    ];
    for (const read of readers) {
      try {
        const result = Jazz.formats(read(), id);
        if (result?.single || result?.pair) return result;
      } catch { /* Player still loading or page access unavailable. */ }
    }
    return {};
  }
  function context() {
    const videoId = Jazz.videoId(location.href);
    if (!videoId) return null;
    const owner = document.querySelector('#owner #channel-name a, ytm-slim-owner-renderer .slim-owner-channel-name');
    return { videoId, sources:sources(videoId), title: document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*[-–]\s*YouTube\s*$/, '').trim() || 'YouTube video',
      channel: location.pathname === '/watch' ? owner?.textContent.trim().slice(0, 100) : '' };
  }
  browser.runtime.onMessage.addListener(m => m?.action === 'context' ? Promise.resolve(context()) : undefined);
  function mount() {
    scheduled = false;
    if (!Jazz.videoId(location.href)) { host?.remove(); return; }
    const bar = location.pathname === '/watch' && document.querySelector('ytd-watch-metadata #actions #top-level-buttons-computed, ytd-watch-metadata #actions');
    if (!host) {
      host = document.createElement('span');
      host.dataset.jazztubeLauncher = '';
      const root = host.attachShadow({ mode:'closed' });
      const css = document.createElement('style');
      css.textContent = ':host{display:inline-flex!important;vertical-align:middle;margin:0 6px;flex-shrink:0}:host([floating]){position:fixed;bottom:22px;right:22px;z-index:2000}button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:7px;padding:0 15px;height:36px;border-radius:20px;background:#c6ff6a;color:#182118;font:700 14px/1 system-ui,sans-serif;letter-spacing:-.3px}button:hover{background:#d4ff97}button:focus-visible{outline:3px solid #599437;outline-offset:3px}svg{width:17px;height:17px}';
      const b = document.createElement('button');
      b.type = 'button'; b.title = 'Open JazzTube download studio';
      const ns = 'http://www.w3.org/2000/svg';
      const icon = document.createElementNS(ns,'svg');
      icon.setAttribute('viewBox','0 0 24 24');
      icon.setAttribute('aria-hidden','true');
      const strokes = document.createElementNS(ns,'path');
      strokes.setAttribute('d','m3 13-1 5m8-11-2 12m9-16-2 12m7-7-1 5');
      strokes.setAttribute('fill','none');
      strokes.setAttribute('stroke','currentColor');
      strokes.setAttribute('stroke-linecap','round');
      strokes.setAttribute('stroke-width','2.7');
      icon.append(strokes);
      b.append(icon,'JazzTube');
      b.addEventListener('click', e => { if (e.isTrusted) browser.runtime.sendMessage({ action:'openStudio' }).catch(() => {}); });
      root.append(css,b);
    }
    const parent = bar || document.body;
    if (!parent) return;
    host.toggleAttribute('floating', !bar);
    if (host.parentElement !== parent) parent.append(host);
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true; setTimeout(mount, 240);
  }
  addEventListener('yt-navigate-finish', schedule);
  addEventListener('popstate', schedule);
  new MutationObserver(schedule).observe(document.documentElement, { childList:true, subtree:true });
  mount();
})();

