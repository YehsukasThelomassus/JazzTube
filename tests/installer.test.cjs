'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname,'..');
const {validateKit,resolveTools} = require('../install.cjs');
test('Verify both packaged models and detect partial extraction before installing', () => {
  assert.doesNotThrow(() => validateKit(root));
  assert.throws(() => validateKit(path.join(root,'tests')),/Extract the entire ZIP/);
});
test('WinGet installs only missing packages, discovers new links and skips aria2', () => {
  const available = {winget:'pkg'};
  const installed = [];
  const find = name => available[name];
  const run = (name,args) => {
    if (name === 'pkg') {
      installed.push(args[2]);
      if (args[2] === 'yt-dlp.yt-dlp') available['yt-dlp']='downloader';
      if (args[2] === 'Gyan.FFmpeg') Object.assign(available,{ffmpeg:'encoder',ffprobe:'probe'});
    }
    return {status:0};
  };
  assert.deepEqual(resolveTools(true,find,run),{ytdlp:'downloader',ffmpeg:'encoder',ffprobe:'probe',aria2:undefined});
  available.aria2c = 'ranges';
  assert.equal(resolveTools(true,find,run).aria2,'ranges');
  assert.deepEqual(installed,['yt-dlp.yt-dlp','Gyan.FFmpeg']);
});
test('Actionable messages for missing WinGet, blocked tools, stale PATH and failed installation', () => {
  assert.throws(() => resolveTools(true,()=>null,assert.fail),/App Installer/);
  assert.throws(() => resolveTools(true,()=>null,assert.fail,true),/Missing yt-dlp/);
  assert.throws(() => resolveTools(true,()=> 'bad',()=>({status:1})),/cannot run/);
  for (const status of [0,5]) assert.throws(() => resolveTools(true,n=>n==='winget'&&'pkg',()=>({status})),new RegExp('exit '+status));
});
test('Windows launcher runs in a path containing spaces, ampersand and non-ASCII, and detects an incomplete kit',
  {skip:process.platform !== 'win32'},t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(),'Jazz & Blues \u00e9-'));
    t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
    fs.copyFileSync(path.join(root,'Install JazzTube.cmd'),path.join(dir,'Install JazzTube.cmd'));
    const launch = () => spawnSync(process.env.ComSpec,['/d','/c','call "Install JazzTube.cmd"'],{
      cwd:dir, windowsVerbatimArguments:true, input:'\r\n', timeout:15000, encoding:'utf8', env:{...process.env,PATH:path.dirname(process.execPath)+path.delimiter+process.env.PATH}
    });
    const missing = launch();
    assert.match(missing.stdout,/Extract All/,missing.stderr);
    fs.mkdirSync(path.join(dir,'companion'));
    for (const file of ['host.cjs','artcnn.glsl']) fs.writeFileSync(path.join(dir,'companion',file),'');
    fs.writeFileSync(path.join(dir,'install.cjs'),"console.log('Installer invoked');");
    const result = launch();
    assert.equal(result.status,0,result.stdout+result.stderr);
    assert.match(result.stdout,/Installer invoked/);
  });
