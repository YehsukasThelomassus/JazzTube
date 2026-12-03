'use strict';
globalThis.Jazz = Object.freeze({
  defaults: { target: 0, lastTarget: 2160, engine: 'auto', audio: 'original', lanes: 8 },
  active: ['Queued', 'Starting', 'Working', 'Cancelling'],
  videoId(input) {
    try {
      const url = new URL(input);
      if (url.protocol !== 'https:' || !['www.youtube.com','m.youtube.com'].includes(url.hostname) || url.port) return null;
      const id = url.pathname === '/watch' ? url.searchParams.get('v') : /^\/shorts\/([\w-]{11})\/?$/.exec(url.pathname)?.[1];
      return id && /^[\w-]{11}$/.test(id) ? id : null;
    } catch { return null; }
  },
  prefs(value) {
    const d = this.defaults;
    return {
      target: [0,1080,1440,2160,4320].includes(value?.target) ? value.target : d.target,
      lastTarget: [1080,1440,2160,4320].includes(value?.lastTarget) ? value.lastTarget : d.lastTarget,
      engine: value?.engine === 'cpu' ? 'cpu' : 'auto',
      audio: value?.audio === 'flac' ? 'flac' : 'original',
      lanes: [4,8,16].includes(value?.lanes) ? value.lanes : d.lanes
    };
  }
});

