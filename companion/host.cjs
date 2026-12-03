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
  for (const key of ['ffmpeg', 'ffprobe', 'ytdlp']) {
    if (!path.isAbsolute(settings[key])) throw new Error('Run the JazzTube companion installer.');
    await fs.access(settings[key]).catch(() => { throw new Error('Missing ' + key + '. Run the companion installer again.'); });
  }
  if (!path.isAbsolute(settings.output)) throw new Error('Invalid download folder in companion configuration.');
  return settings;
}
async function openFolder(folder) {
  await fs.mkdir(folder, { recursive: true });
  const app = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'explorer.exe') :
    process.platform === 'darwin' ? '/usr/bin/open' : 'xdg-open';
  await new Promise((ok, fail) => {
    const child = spawn(app, [folder], { stdio: 'ignore', detached: true, windowsHide: true });
    child.once('error', fail);
    child.once('spawn', () => { child.unref(); ok(); });
  });
}
async function receive(m) {
  if (m?.action === 'cancel') { controller?.abort(); return; }
  if (busy) return;
  busy = true;
  controller = new AbortController();
  try {
    const t = await config();
    if (m.action === 'check') send({ type: 'ready', output: t.output, range: Boolean(t.aria2) });
    else if (m.action === 'folder') { await openFolder(t.output); send({ type: 'opened' }); }
    else if (m.action === 'start') {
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

