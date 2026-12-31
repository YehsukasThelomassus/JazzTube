'use strict';
const { run } = require('./process.cjs');
const path = require('node:path');
const fs = require('node:fs/promises');

function validateRequest(m) {
  if (!m || typeof m.videoId !== 'string' || !/^[\w-]{11}$/.test(m.videoId)) throw new Error('Choose a YouTube video.');
  if (![0, 1080, 1440, 2160, 4320].includes(m.target) || !['auto', 'cpu', 'artcnn'].includes(m.engine) ||
      !['original', 'flac'].includes(m.audio) || ![4, 8, 16].includes(m.lanes)) throw new Error('Invalid export settings.');
  return { videoId: m.videoId, target: m.target, engine: m.engine, audio: m.audio, lanes: m.lanes };
}
function safeName(value) {
  let s = String(value).normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, 96).replace(/[. \uD800-\uDBFF]+$/u, '');
  if (!s || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)) s = 'Video ' + s;
  return s.trim();
}
function videoPlan(stream, target) {
  const { width, height, pix_fmt, color_transfer, color_primaries, color_space } = stream;
  if (!target) return { reason: 'Source quality' };
  const maxLong = {1080:1920,1440:2560,2160:3840,4320:7680}[target];
  const sar = /^(\d+):(\d+)$/.exec(stream.sample_aspect_ratio || '');
  const aspect = sar && +sar[1] && +sar[2] ? +sar[1] / +sar[2] : 1;
  const displayW = width * aspect;
  const ratio = Math.min(maxLong / Math.max(displayW, height), target / Math.min(displayW, height));
  if (ratio <= 1.001) return { reason: 'Source already meets target bounds' };
  const side = stream.side_data_list || [];
  if (['smpte2084', 'arib-std-b67'].includes(color_transfer) || color_primaries === 'bt2020' || color_space?.includes('2020') ||
      side.some(x => /DOVI|HDR|mastering display/i.test(x.side_data_type))) return { reason: 'Original HDR / wide-gamut video preserved' };
  if (side.some(x => x.rotation) || !/^yuvj?420p(10le)?$/.test(pix_fmt) ||
      !['progressive', 'unknown', undefined].includes(stream.field_order)) {
    return { reason: 'Original video preserved for this pixel format, rotation or field order' };
  }
  return { w: Math.max(2, 2 * Math.round(displayW * ratio / 2)), h: Math.max(2, 2 * Math.round(height * ratio / 2)), ratio };
}
async function inspect(tools, file, signal) {
  const raw = await run(tools.ffprobe, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { signal, capture: true });
  const info = JSON.parse(raw);
  const video = info.streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const audio = info.streams.filter(s => s.codec_type === 'audio');
  if (!video?.width || !video?.height || !audio.length) throw new Error('The downloaded file needs a readable video and audio stream.');
  return { video, audio, duration: Number(info.format?.duration) || 0 };
}
function downloadArgs(t, spec) {
  const range = t.aria2 ? ['--downloader', 'http,https:aria2c',
    '--downloader-args', 'aria2c:-x ' + spec.lanes + ' -s ' + spec.lanes + ' -k 2M --file-allocation=none --summary-interval=1'] : [];
  return ['--ignore-config', '--no-plugin-dirs', '--no-playlist', '--no-cache-dir', '--no-color', '--newline',
    '--no-js-runtimes', '--js-runtimes', 'node:' + process.execPath, '--ffmpeg-location', path.dirname(t.ffmpeg),
    '--match-filter', '!is_live & !is_upcoming', '--format', 'bv+ba/b', '--format-sort', 'res,fps,hdr,vcodec,lang,channels,acodec,br',
    '--concurrent-fragments', String(spec.lanes), '--retries', '5', '--fragment-retries', '5', '--abort-on-unavailable-fragments',
    '--merge-output-format', 'mkv', '--remux-video', 'mkv', '--no-simulate', '--progress', '--progress-delta', '0.5',
    '--print', 'before_dl:JT_TITLE\t%(title)j',
    '--progress-template', 'download:JT_RATE\t%(info.vcodec)s\t%(progress._percent_str)s\t%(progress._speed_str)s\t%(progress._eta_str)s',
    ...range, '-o', 'source.%(ext)s', '--', 'https://www.youtube.com/watch?v=' + spec.videoId];
}
// Both shaders check actual pixel dimensions before SAR correction.
function neural(info, plan) {
  return plan.w > info.video.width * 1.30 && plan.h > info.video.height * 1.30;
}
function renderArgs(source, dest, info, plan, engine, extra) {
  const args = ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y'];
  if (plan.w && engine !== 'cpu') args.push('-init_hw_device', 'vulkan=jt', '-filter_hw_device', 'jt');
  args.push('-i', source, '-map', '0:' + info.video.index, '-map', '0:a');
  if (extra) args.push('-map', '0:a:0');
  args.push('-map_metadata', '0', '-map_chapters', '0', '-c', 'copy');
  if (plan.w) {
    const size = 'w=' + plan.w + ':h=' + plan.h;
    const filter = engine !== 'cpu' ?
      'hwupload,libplacebo=' + size + ':upscaler=ewa_lanczos:downscaler=ewa_lanczos:sigmoid=1:format=yuv420p10le' +
       (neural(info, plan) ? ':custom_shader_path=' + (engine === 'artcnn' ? 'artcnn' : 'fsrcnnx') + '.glsl' : '') + ',hwdownload,format=yuv420p10le,setsar=1' :
      'zscale=' + size + ':filter=spline36:dither=error_diffusion,format=yuv420p10le,setsar=1';
    args.push('-vf', filter, '-c:v', 'libx265', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p10le',
      '-fps_mode:v', 'passthrough', '-enc_time_base:v', 'filter', '-x265-params', 'log-level=error');
    for (const [option, key] of [['-colorspace', 'color_space'], ['-color_primaries', 'color_primaries'],
      ['-color_trc', 'color_transfer'], ['-color_range', 'color_range']]) {
      if (info.video[key] && info.video[key] !== 'unknown') args.push(option, info.video[key]);
    }
  }
  if (extra) {
    const a = ':a:' + info.audio.length;
    args.push('-c' + a, 'flac', '-filter' + a, 'aresample=96000:resampler=soxr:precision=28',
      '-sample_fmt' + a, 's32', '-bits_per_raw_sample' + a, '24', '-metadata:s' + a, 'title=JazzTube 96 kHz FLAC',
      '-disposition' + a, '0', '-disposition:a:0', '+default');
  }
  return [...args, '-progress', 'pipe:1', '-nostats', dest];
}
async function enhance(t, spec, source, dir, info, signal, progress) {
  const plan = videoPlan(info.video, spec.target);
  const extra = spec.audio === 'flac' && Number(info.audio[0].sample_rate) < 96000;
  const audioNote = spec.audio === 'flac' && !extra ? ' · Audio already at 96 kHz or higher' : '';
  if (!plan.w && !extra) return { file: source, note: plan.reason + audioNote };
  const dest = path.join(dir, 'render.mkv');
  const engines = plan.w && spec.engine !== 'cpu' ? ['gpu', 'cpu'] : ['cpu'];
  if (spec.engine === 'artcnn' && neural(info, plan)) engines.unshift('artcnn');
  for (const engine of engines) {
    const name = !plan.w ? plan.reason : engine === 'artcnn' ? 'ArtCNN C4F32 + EWA Lanczos' : engine === 'gpu' ?
      (neural(info, plan) ? 'FSRCNNX + EWA Lanczos' + (spec.engine === 'artcnn' ? ' (ArtCNN fallback)' : '') : 'EWA Lanczos') :
      (engines.length > 1 ? 'Spline36 (GPU fallback)' : 'Spline36');
    const stage = plan.w ? name + ' · ' + plan.w + ' × ' + plan.h : 'Adding 96 kHz FLAC';
    progress({ phase: 'Processing', detail: stage });
    try {
      await run(t.ffmpeg, renderArgs(source, dest, info, plan, engine, extra), {
        cwd: __dirname, signal, line(line) {
          if (line.startsWith('out_time_us=') && info.duration) {
            const pct = Number(line.slice(12)) / 1e4 / info.duration;
            if (Number.isFinite(pct)) progress({ phase: 'Processing', percent: Math.min(99, Math.max(0, pct)), detail: stage });
          }
        }
      });
      const out = await inspect(t, dest, signal);
      const originals = info.audio.every((s, i) => out.audio[i]?.codec_name === s.codec_name && out.audio[i]?.channels === s.channels && out.audio[i]?.sample_rate === s.sample_rate);
      if (!originals || (plan.w && (out.video.width !== plan.w || out.video.height !== plan.h)) ||
          (extra && (out.audio.at(-1)?.codec_name !== 'flac' || Number(out.audio.at(-1)?.sample_rate) !== 96000)) ||
          (info.duration && Math.abs(out.duration - info.duration) > 0.6)) throw new Error('Output validation failed.');
      return { file: dest, note: (plan.w ? out.video.width + ' × ' + out.video.height + ' · ' : '') +
        name + (extra ? ' · Original + 96 kHz FLAC' : audioNote) };
    } catch (error) {
      if (signal.aborted || engine === 'cpu' || /no space left|disk full/i.test(error.message)) throw error;
    }
  }
}
async function publish(file, out, stem) {
  for (let n = 1; n <= 999; n++) {
    const name = stem + (n === 1 ? '' : ' (' + n + ')') + '.mkv';
    const dest = path.join(out, name);
    try {
      await fs.link(file, dest);
    } catch (error) {
      if (error.code === 'EEXIST') continue;
      if (!['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'EINVAL', 'EXDEV', 'ENOSYS'].includes(error.code)) throw error;
      // Filesystems without hard links get a unique name and an atomic same-volume move.
      const unique = path.join(out, stem + ' ' + require('node:crypto').randomUUID() + '.mkv');
      await fs.rename(file, unique);
      return unique;
    }
    return dest;
  }
  throw new Error('Too many files with the same name.');
}
async function download(t, input, signal, progress) {
  const spec = validateRequest(input);
  await fs.mkdir(t.output, { recursive: true });
  const dir = await fs.mkdtemp(path.join(t.output, '.jazztube-'));
  const source = path.join(dir, 'source.mkv');
  let title = spec.videoId;
  try {
    progress({ phase: 'Finding streams', detail: 'Selecting the best available video and audio' });
    const env = { ...process.env };
    const pathKey = Object.keys(env).find(key => key.toLowerCase() === 'path') || 'PATH';
    if (t.aria2) env[pathKey] = path.dirname(t.aria2) + path.delimiter + (env[pathKey] || '');
    const options = { cwd: dir, env, signal, line(value) {
      if (value.startsWith('JT_TITLE\t')) {
        try { title = String(JSON.parse(value.slice(9))).slice(0, 240); } catch {}
        progress({ title, phase: 'Downloading', detail: 'Connecting to the media server' });
      } else if (value.startsWith('JT_RATE\t')) {
        const [, video, percent, speed, eta] = value.split('\t');
        const p = parseFloat(percent);
        progress({ phase: video === 'none' ? 'Downloading audio' : 'Downloading video',
          percent: Number.isFinite(p) ? Math.min(100, p) : null, detail: [speed, eta && eta !== 'NA' ? eta.trim() + ' left' : ''].filter(Boolean).join(' · ').trim() });
      } else if (t.aria2 && /^\[#/.test(value.trim())) {
        const pct = /\((\d+)%\)/.exec(value);
        const rate = /DL:([^\s\]]+)/.exec(value);
        if (rate) progress({ phase: 'Downloading', percent: pct ? Number(pct[1]) : null, detail: rate[1] + '/s' });
      }
    }};
    try { await run(t.ytdlp, downloadArgs(t, spec), options); }
    catch (error) {
      if (!t.aria2 || signal.aborted || !/aria2c|external downloader/i.test(error.message)) throw error;
      progress({ phase: 'Reconnecting', detail: 'Retrying with the native downloader' });
      // Discard incomplete externally allocated ranges before changing transfer engines.
      for (const name of await fs.readdir(dir)) await fs.rm(path.join(dir, name), { recursive: true, force: true });
      await run(t.ytdlp, downloadArgs({ ...t, aria2: null }, spec), options);
    }
    if (signal.aborted) throw new Error('Cancelled');
    try { await fs.access(source); } catch { throw new Error('No finished video was available. Live and upcoming broadcasts must finish first.'); }
    const info = await inspect(t, source, signal);
    let result;
    try {
      result = await enhance(t, spec, source, dir, info, signal, progress);
    } catch (error) {
      if (signal.aborted) throw error;
      result = { file: source, note: 'Source saved. Enhancement failed: ' + error.message };
    }
    if (signal.aborted) throw new Error('Cancelled');
    const stem = safeName(title) + ' [' + spec.videoId + ']';
    const file = await publish(result.file, t.output, stem);
    return { title, file, detail: result.note };
  } finally { await fs.rm(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 }); }
}
module.exports = { validateRequest, safeName, videoPlan, inspect, downloadArgs, renderArgs, enhance, publish, download };

