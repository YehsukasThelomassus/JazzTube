'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { EventEmitter } = require('node:events');
const vm = require('node:vm');

test('Folder and playback requests use the desktop opener and report its result', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'jazz-open-'));
  t.after(() => fs.rm(root, {recursive:true, force:true}));
  const output = path.join(root, 'downloads');
  await fs.writeFile(path.join(root, 'config.json'), JSON.stringify({output}));
  const requests = [];
  let exitCode = 0;
  const spawn = (app, args, options) => {
    requests.push({app,args,options});
    const child = new EventEmitter();
    setImmediate(() => child.emit('close', exitCode));
    return child;
  };
  const stdout = new EventEmitter(), stdin = new EventEmitter();
  let resolveReply;
  stdout.write = frame => resolveReply(JSON.parse(frame.subarray(4)));
  const proc = Object.assign(new EventEmitter(), {stdin, stdout, platform:'win32', env:{SystemRoot:'C:\\Windows'}});
  const context = {Buffer, process:proc, AbortController, __dirname:root,
    require: id => id === './media.cjs' ? {} : id === 'node:child_process' ? {spawn} : require(id)};
  vm.runInNewContext(await fs.readFile(path.join(__dirname,'../companion/host.cjs'),'utf8'), context);
  function send(message) {
    const data = Buffer.from(JSON.stringify(message));
    const header = Buffer.alloc(4);
    header['writeUInt32' + os.endianness()](data.length);
    return new Promise(resolve => {
      resolveReply = resolve;
      stdin.emit('data', Buffer.concat([header,data]));
    });
  }
  assert.equal((await send({action:'folder'})).type,'opened');
  assert.equal(requests[0].options.env.JAZZTUBE_OPEN_TARGET, output);
  const file = path.join(output, "Jazz & 'Soul'.mkv");
  await fs.writeFile(file, '');
  assert.equal((await send({action:'play',file})).type,'opened');
  assert.equal(requests[1].options.env.JAZZTUBE_OPEN_TARGET,file);
  assert.ok(!requests[1].args.join(' ').includes(file));
  for (const invalid of [path.join(root,'elsewhere.mkv'),path.join(output,'missing.mkv'),path.join(output,'other.exe')]) {
    assert.equal((await send({action:'play', file:invalid})).type,'error');
  }
  assert.equal(requests.length,2);
  exitCode = 1;
  assert.equal((await send({action:'folder'})).type,'error');
});
