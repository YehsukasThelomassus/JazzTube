'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { download } = require('./media.cjs');
const order = os.endianness() === 'LE' ? 'LE' : 'BE';
let buffer = Buffer.alloc(0);
let busy = false;
let closed = false;
let controller;
function send(message) {
  if (closed) return;
  const data = Buffer.from(JSON.stringify(message));
  const size = Buffer.alloc(4);
  size['writeUInt32' + order](data.length);
  process.stdout.write(Buffer.concat([size, data]));
}
async function config() {
  const settings = JSON.parse((await fs.readFile(path.join(__dirname, 'config.json'), 'utf8')).replace(/^\uFEFF/, ''));
  if (!path.isAbsolute(settings.output)) throw new Error('Invalid download folder in companion configuration.');
  return settings;
}
async function checkTools(settings) {
  for (const key of ['ffmpeg', 'ffprobe', 'ytdlp']) {
    if (!settings[key] || !path.isAbsolute(settings[key])) throw new Error('Run the JazzTube companion installer.');
    await fs.access(settings[key]).catch(() => { throw new Error('Missing ' + key + '. Run the companion installer again.'); });
  }
  if (settings.aria2) await fs.access(settings.aria2).catch(() => { delete settings.aria2; });
}
async function savedFile(folder, file) {
  if (typeof file !== 'string' || !path.isAbsolute(file) ||
      path.relative(folder, path.dirname(file)) !== '' ||
      path.extname(file).toLowerCase() !== '.mkv' ||
      (process.platform === 'win32' && /[:]/.test(path.basename(file)))) {
    throw new Error('This export is outside the configured download folder.');
  }
  const stat = await fs.lstat(file).catch(() => null);
  if (!stat?.isFile()) throw new Error('This saved video was moved or deleted. Open the download folder to locate it.');
  return file;
}
async function openTarget(target) {
  const windows = process.platform === 'win32';
  const app = windows ? path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') :
    process.platform === 'darwin' ? '/usr/bin/open' : 'xdg-open';
  // Ask the desktop shell to open the item using the user's own association.
  const args = windows ? ['-NoProfile', '-NonInteractive', '-Command',
    "$ErrorActionPreference='Stop'; (New-Object -ComObject Shell.Application).ShellExecute($env:JAZZTUBE_OPEN_TARGET, '', '', 'open', 1)"] : [target];
  await new Promise((resolve, reject) => {
    const child = spawn(app, args, { stdio: 'ignore', windowsHide: true,
      env: windows ? { ...process.env, JAZZTUBE_OPEN_TARGET: target } : process.env });
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve() : reject(new Error('The system could not open this item. Check the default application and try again.')));
  });
}
async function receive(m) {
  if (m?.action === 'cancel') { controller?.abort(); return; }
  if (busy) return;
  busy = true;
  controller = new AbortController();
  try {
    if(m.action==='availability'){
      if(typeof m.hash!=='string'||!/^[a-f0-9]{40}$/.test(m.hash)) throw Error('Invalid archive identifier.');
      try {
        const response=await fetch('http://127.0.0.1:8080/api/v2/torrents/properties?hash='+m.hash,
          {redirect:'error',credentials:'omit',signal:AbortSignal.timeout(3500)});
        if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error();
        let size=0; const chunks=[];
        for await(const part of response.body){size+=part.length;if(size>32768)throw Error();chunks.push(part)}
        const complete=JSON.parse(Buffer.concat(chunks).toString('utf8')).seeds_total;
        if(!Number.isInteger(complete)||complete<0||complete>10000000)throw Error();
        send({type:'availability',complete});return;
      }catch{throw Error('Local peer count unavailable. Use a manual count.')}
    }
    const t = await config();
    if (m.action === 'check') { await checkTools(t); send({ type: 'ready', output: t.output, desktopOpen: true, artcnn: true, range: Boolean(t.aria2) }); }
    else if (m.action === 'folder') { await fs.mkdir(t.output, { recursive: true }); await openTarget(t.output); send({ type: 'opened' }); }
    else if (m.action === 'play') { await openTarget(await savedFile(t.output, m.file)); send({ type: 'opened' }); }
    else if (m.action === 'start') {
      await checkTools(t);
      const result = await download(t, m, controller.signal, p => send({ ...p, type: 'progress' }));
      send({ type: 'done', ...result });
    } else throw new Error('Unknown JazzTube operation.');
  } catch (error) {
    send({ type: controller.signal.aborted ? 'cancelled' : 'error', detail: error.message.slice(0, 500) });
  } finally { busy = false; }
}
function disconnect() { closed = true; controller?.abort(); }
process.stdout.on('error', disconnect);
process.stdin.on('end', disconnect);
process.stdin.on('error', disconnect);
process.on('SIGTERM', () => { disconnect(); process.stdin.destroy(); });
process.stdin.on('data', chunk => {
  buffer = Buffer.concat([buffer, chunk]);
  while (buffer.length >= 4) {
    const size = buffer['readUInt32' + order](0);
    if (!size || size > 65536) { disconnect(); process.stdin.destroy(); return; }
    if (buffer.length < size + 4) break;
    const frame = buffer.subarray(4, size + 4);
    buffer = buffer.subarray(size + 4);
    try { void receive(JSON.parse(frame)); } catch { send({ type: 'error', detail: 'Invalid message.' }); }
  }
});

