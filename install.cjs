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
const shaders = {
  'fsrcnnx.glsl': 'd5a24a271e5d9a3f7f7a053b150c460a44c25b3cf7f770857d57cc3a2e1c9965',
  'artcnn.glsl': 'f773bce6cf5fe7e5e5d599a695edd40df5cd7a20c3d08c4d164d07591d5bead3'
};
function validateKit(root) {
  for (const file of ['host.cjs','media.cjs','process.cjs', ...Object.keys(shaders)]) {
    const source = path.join(root, 'companion', file);
    if (!fs.existsSync(source)) throw new Error('Missing ' + file + '. Extract the entire ZIP into a new folder before running setup.');
    if (shaders[file] && require('node:crypto').createHash('sha256').update(fs.readFileSync(source)).digest('hex') !== shaders[file])
      throw new Error(file + ' checksum mismatch. Download a fresh kit and use Extract All.');
  }
  for (const file of ['LGPL-3.0.txt','GPL-3.0.txt']) if (!fs.existsSync(path.join(root,'licenses',file)))
    throw new Error('Missing license files. Extract the entire JazzTube ZIP.');
}
function executable(name) {
  const dirs = (process.env.PATH || '').split(path.delimiter);
  if (win) {
    dirs.push(path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links'),
      path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WindowsApps'));
    if (process.env.ProgramFiles) dirs.push(path.join(process.env.ProgramFiles, 'WinGet', 'Links'));
  }
  for (const dir of dirs) {
    const clean = dir.replace(/^"|"$/g, '');
    if (!path.isAbsolute(clean)) continue;
    const file = path.join(clean, name + (win ? '.exe' : ''));
    try { fs.accessSync(file, fs.constants.X_OK); if (fs.statSync(file).isFile()) return file; } catch {}
  }
}
function resolveTools(windows, find, run, checkOnly = false) {
  const attempted = new Set();
  function requireTool(name, id) {
    let file = find(name);
    if (!file && windows && !checkOnly && !attempted.has(id)) {
      const manager = find('winget');
      if (!manager) throw new Error('Missing ' + name + ' and WinGet. Update App Installer in Microsoft Store or install ' + id + ' manually, then reopen setup.');
      attempted.add(id);
      console.log('Installing ' + id + ' with WinGet ...');
      const result = run(manager, ['install', '--id', id, '--exact', '--source', 'winget'], { stdio: 'inherit' });
      file = find(name);
      if (!file) throw new Error(id + ' is still unavailable. WinGet: ' + (result.error?.message || 'exit ' + result.status) +
        '. Finish package prompts, open a fresh terminal and rerun setup. Manual install details are in README.md.');
    }
    if (!file) throw new Error('Missing ' + name + '. Install ' + id + ' on PATH, then reopen setup. See README.md.');
    const result = run(file, [name === 'yt-dlp' ? '--version' : '-version'], {encoding:'utf8', windowsHide:true, timeout:30000});
    if (result.status !== 0) throw new Error(name + ' was found but cannot run (' + (result.error?.message || 'exit ' + result.status) + '). Repair ' + id + ' before retrying.');
    console.log(name + ' ready: ' + (result.stdout || '').split(/\r?\n/)[0].slice(0,100));
    return file;
  }
  const ytdlp = requireTool('yt-dlp', 'yt-dlp.yt-dlp');
  const ffmpeg = requireTool('ffmpeg', windows ? 'Gyan.FFmpeg' : 'FFmpeg');
  const ffprobe = requireTool('ffprobe', windows ? 'Gyan.FFmpeg' : 'FFmpeg');
  const aria2 = find('aria2c');
  return { ytdlp, ffmpeg, ffprobe, aria2 };
}
function registry(args) {
  const result = spawnSync(path.join(process.env.SystemRoot, 'System32', 'reg.exe'), args, { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('Firefox registration failed for this Windows account. Check whether local policy permits native messaging. ' + (result.error?.message || 'reg.exe exit ' + result.status));
}
function install() {
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Install Node.js 22 or newer and rerun setup.');
  validateKit(__dirname);
  const checkOnly = process.argv[2] === '--check';
  const { ytdlp, ffmpeg, ffprobe, aria2 } = resolveTools(win, executable, spawnSync, checkOnly);
  if (checkOnly) { console.log('Kit and required tools passed. Registration was not changed.'); return; }
  let downloads = path.join(os.homedir(), 'Downloads');
  if (win) {
    const known = spawnSync(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command',
      "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path"], { encoding: 'utf8', windowsHide: true });
    if (known.status === 0 && path.isAbsolute(known.stdout.trim())) downloads = known.stdout.trim();
  }
  const output = path.join(downloads, 'JazzTube');
  try {
    fs.mkdirSync(output, {recursive:true});
    const probe = fs.mkdtempSync(path.join(output, '.jazztube-check-'));
    fs.rmdirSync(probe);
  } catch (error) { throw new Error('Cannot write to ' + output + ' (' + error.code + '). Check folder access and free space.'); }
  fs.mkdirSync(target, { recursive: true });
  fs.mkdirSync(nativeDir, { recursive: true });
  for (const file of ['host.cjs', 'process.cjs', 'media.cjs', 'fsrcnnx.glsl','artcnn.glsl'])
    fs.copyFileSync(path.join(__dirname, 'companion', file), path.join(target, file));
  fs.cpSync(path.join(__dirname, 'licenses'), path.join(appRoot, 'licenses'), { recursive: true });
  fs.writeFileSync(path.join(target, 'config.json'), JSON.stringify({ ytdlp, ffmpeg, ffprobe, aria2, output }, null, 2));
  const launcher = path.join(target, win ? 'launch.bat' : 'launch.sh');
  const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
  const cmdQuote = value => '"' + value.replaceAll('%', '%%') + '"';
  const script = path.join(target, 'host.cjs');
  fs.writeFileSync(launcher, win ? '@echo off\r\nsetlocal DisableDelayedExpansion\r\nchcp 65001 >nul\r\n' + cmdQuote(process.execPath) + ' "%~dp0host.cjs"\r\n' :
    '#!/bin/sh\nexec ' + quote(process.execPath) + ' ' + quote(script) + '\n', { mode: 0o755 });
  fs.writeFileSync(manifest, JSON.stringify({ name: hostName, description:'JazzTube media processor',
    type:'stdio', path:launcher, allowed_extensions:[hostId] }, null, 2));
  if (win) registry(['ADD', key, '/ve', '/t', 'REG_SZ', '/d', manifest, '/f']);
  console.log('\nCompanion ready. Files will be saved in ' + output + '\nOpen JazzTube in Firefox and click Check connection.');
}
module.exports = { validateKit, resolveTools };
if (require.main === module) try {
  if (process.argv[2] === '--uninstall') {
    if (win) registry(['DELETE', key, '/f']);
    fs.rmSync(manifest, { force: true });
    // Remove only files the installer owns.
    for (const file of ['launch.bat','launch.sh','host.cjs','process.cjs','media.cjs','config.json','fsrcnnx.glsl','artcnn.glsl'])
      fs.rmSync(path.join(target,file), { force: true });
    console.log('Companion unregistered. Downloaded videos remain in your download folder.');
  } else install();
} catch (error) { console.error(error.message); process.exitCode = 1; }

