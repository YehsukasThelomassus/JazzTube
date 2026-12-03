'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const win = process.platform === 'win32';
const hostName = 'com.jazztube.studio';
const hostId = 'jazztube@local.studio';
const appRoot = win ? path.join(process.env.LOCALAPPDATA, 'JazzTube') : path.join(os.homedir(), '.local', 'share', 'JazzTube');
const target = path.join(appRoot, 'companion');
const nativeDir = win ? appRoot : process.platform === 'darwin' ?
  path.join(os.homedir(), 'Library', 'Application Support', 'Mozilla', 'NativeMessagingHosts') :
  path.join(os.homedir(), '.mozilla', 'native-messaging-hosts');
const manifest = path.join(nativeDir, hostName + '.json');
const key = 'HKCU\\Software\\Mozilla\\NativeMessagingHosts\\' + hostName;
function executable(name) {
  const dirs = (process.env.PATH || '').split(path.delimiter);
  if (win) dirs.push(path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links'));
  for (const dir of dirs.filter(Boolean)) {
    const file = path.resolve(dir.replace(/^"|"$/g, ''), name + (win ? '.exe' : ''));
    try { fs.accessSync(file, fs.constants.X_OK); if (fs.statSync(file).isFile()) return file; } catch {}
  }
}
function getTool(name, id, optional = false) {
  let found = executable(name);
  if (!found && win) {
    console.log('Installing ' + name + ' with Windows Package Manager ...');
    const result = spawnSync('winget.exe', ['install', '--id', id, '--exact', '--source', 'winget', '--accept-package-agreements', '--accept-source-agreements'], { stdio: 'inherit' });
    found = executable(name);
    if (!found && !optional) throw new Error('Install ' + id + ' with WinGet, open a fresh terminal, and run setup again. ' + (result.error?.message || ''));
  }
  if (!found && !optional) throw new Error('Install ' + name + ' and rerun setup (see README.md).');
  return found;
}
function registry(args) {
  const result = spawnSync(path.join(process.env.SystemRoot, 'System32', 'reg.exe'), args, { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('Firefox companion registration failed.');
}
function install() {
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Install Node.js 22 or newer and rerun setup.');
  const ytdlp = getTool('yt-dlp', 'yt-dlp.yt-dlp');
  const ffmpeg = getTool('ffmpeg', 'Gyan.FFmpeg');
  const ffprobe = getTool('ffprobe', 'Gyan.FFmpeg');
  const aria2 = getTool('aria2c', 'aria2.aria2', true);
  let downloads = path.join(os.homedir(), 'Downloads');
  if (win) {
    const known = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path"], { encoding: 'utf8', windowsHide: true });
    if (known.status === 0 && path.isAbsolute(known.stdout.trim())) downloads = known.stdout.trim();
  }
  const output = path.join(downloads, 'JazzTube');
  fs.mkdirSync(target, { recursive: true });
  fs.mkdirSync(nativeDir, { recursive: true });
  const shader = fs.readFileSync(path.join(__dirname, 'companion', 'fsrcnnx.glsl'));
  const hash = require('node:crypto').createHash('sha256').update(shader).digest('hex');
  if (hash !== 'd5a24a271e5d9a3f7f7a053b150c460a44c25b3cf7f770857d57cc3a2e1c9965') throw new Error('Bundled shader checksum mismatch. Extract the JazzTube ZIP again.');
  for (const file of ['host.cjs', 'process.cjs', 'media.cjs', 'fsrcnnx.glsl'])
    fs.copyFileSync(path.join(__dirname, 'companion', file), path.join(target, file));
  fs.cpSync(path.join(__dirname, 'licenses'), path.join(appRoot, 'licenses'), { recursive: true });
  fs.writeFileSync(path.join(target, 'config.json'), JSON.stringify({ ytdlp, ffmpeg, ffprobe, aria2, output }, null, 2));
  const launcher = path.join(target, win ? 'launch.bat' : 'launch.sh');
  const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
  const cmdQuote = value => '"' + value.replaceAll('%', '%%') + '"';
  const script = path.join(target, 'host.cjs');
  fs.writeFileSync(launcher, win ? '@echo off\r\nsetlocal DisableDelayedExpansion\r\n' + cmdQuote(process.execPath) + ' ' + cmdQuote(script) + '\r\n' :
    '#!/bin/sh\nexec ' + quote(process.execPath) + ' ' + quote(script) + '\n', { mode: 0o755 });
  fs.writeFileSync(manifest, JSON.stringify({ name: hostName, description:'JazzTube media processor',
    type:'stdio', path:launcher, allowed_extensions:[hostId] }, null, 2));
  if (win) registry(['ADD', key, '/ve', '/t', 'REG_SZ', '/d', manifest, '/f']);
  console.log('\nCompanion ready. Files will be saved in ' + output + '\nLoad the Firefox extension as described in README.md.');
}
try {
  if (process.argv[2] === '--uninstall') {
    if (win) registry(['DELETE', key, '/f']);
    fs.rmSync(manifest, { force: true });
    // Remove only files the installer owns.
    for (const file of ['launch.bat','launch.sh','host.cjs','process.cjs','media.cjs','config.json','fsrcnnx.glsl'])
      fs.rmSync(path.join(target,file), { force: true });
    console.log('Companion unregistered. Downloaded videos remain in your download folder.');
  } else install();
} catch (error) { console.error(error.message); process.exitCode = 1; }

