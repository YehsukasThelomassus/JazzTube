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
  // Page objects and URLs are untrusted. Never accept arbitrary origins, byte
  // ranges, encrypted tracks, live playlists or a stale navigation response.
  mediaURL(value) {
    if (typeof value !== 'string' || value.length > 16384) return false;
    try {
      const u = new URL(value);
      if (u.protocol !== 'https:' || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.googlevideo\.com$/.test(u.hostname) ||
          u.username || u.password || u.port || u.hash || u.pathname !== '/videoplayback' ||
          ['range','sq','s','live','sourceBuffer'].some(k => u.searchParams.has(k))) return false;
      const expires = u.searchParams.get('expire');
      return !expires || Number(expires) > Date.now() / 1000 + 30;
    } catch { return false; }
  },
  limit: 256 * 1024 * 1024,
  formats(response, id) {
    if (!id || response?.videoDetails?.videoId !== id || response.playabilityStatus?.status !== 'OK' ||
        response.videoDetails.isLive || response.videoDetails.isUpcoming) return null;
    const data = response.streamingData;
    if (!data || data.drmFamilies?.length || data.licenseInfos?.length) return null;
    const read = (items, adaptive) => {
      const list = [];
      if (!Array.isArray(items)) return list;
      for (let i = 0; i < Math.min(items.length, 200); i++) {
        const f = items[i];
        if (!f || f.signatureCipher || f.cipher || f.drmFamilies?.length || f.drmTrackType || f.isDrc) continue;
        const url = f.url, mime = f.mimeType, height = f.height;
        if (!this.mediaURL(url) || typeof mime !== 'string') continue;
        const video = /^video\/(mp4|webm)(?:;|$)/.exec(mime);
        if (video && (!Number.isInteger(height) || height < 1 || height > 16384)) continue;
        const rate = Number(f.bitrate) || 0;
        if (!adaptive) {
          if (video && (f.audioQuality || /mp4a|opus|vorbis/i.test(mime))) {
            list.push({ url, ext:video[1], height, rate });
          }
          continue;
        }
        const size = Number(f.contentLength);
        if (!Number.isSafeInteger(size) || size <= 0 || size >= this.limit || !f.initRange || !f.indexRange) continue;
        if (/^video\/mp4;.*avc1/i.test(mime) && !f.audioQuality)
          list.push({ url, size, height, rate });
        if (/^audio\/mp4;.*mp4a/i.test(mime) && (!f.audioTrack || f.audioTrack.audioIsDefault))
          list.push({ url, size, rate });
      }
      return list.sort((a,b) => (b.height || 0) - (a.height || 0) || b.rate - a.rate);
    };
    const single = read(data.formats, false)[0];
    const parts = read(data.adaptiveFormats, true);
    let pair;
    for (const video of parts.filter(p => p.height)) {
      const audio = parts.find(p => !p.height && p.size + video.size <= this.limit);
      if (audio) { pair = { video, audio, height:video.height, ext:'mp4' }; break; }
    }
    return { single, pair:!single || pair?.height > single.height ? pair : undefined };
  },
  filename(title, id, ext) {
    let name = String(title).normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .replace(/\s+/g,' ').replace(/^[. ]+/, '').slice(0,72).replace(/[. \uD800-\uDBFF]+$/u,'');
    if (!name || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) name = 'Video';
    return 'JazzTube/' + name + ' [' + id + '].' + ext;
  },
  prefs(value) {
    const d = this.defaults;
    return {
      target: [0,1080,1440,2160,4320].includes(value?.target) ? value.target : d.target,
      lastTarget: [1080,1440,2160,4320].includes(value?.lastTarget) ? value.lastTarget : d.lastTarget,
      engine: ['cpu','artcnn'].includes(value?.engine) ? value.engine : 'auto',
      best: value?.best === true,
      audio: value?.audio === 'flac' ? 'flac' : 'original',
      lanes: [4,8,16].includes(value?.lanes) ? value.lanes : d.lanes
    };
  }
});

