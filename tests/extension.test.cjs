'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname,'..','extension',file),'utf8');
const videoId = 'BaW_jenozKc';
const tabURL = 'https://www.youtube.com/watch?v=' + videoId;
const url = 'https://rr1.googlevideo.com/videoplayback?itag=18';
const single = {url,height:360,ext:'mp4'};
const studio = 'moz-extension://test/studio.html';
const wait = () => new Promise(resolve => setImmediate(resolve));
test('No blanket native, download, external media or open-file permission. Studio references valid controls.',()=>{
  const manifest = JSON.parse(read('manifest.json'));
  assert.deepEqual(manifest.permissions,['storage','https://www.youtube.com/*','https://m.youtube.com/*']);
  assert.deepEqual(manifest.optional_permissions,['downloads','nativeMessaging','https://*.googlevideo.com/*']);
  const html = read('studio.html'), ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for (const match of read('studio.js').matchAll(/\$\('(\w+)'\)/g)) assert.ok(ids.includes(match[1]),match[1]);
});
function app() {
  let listener, stored, native = 0, currentURL = tabURL, dl = null;
  let state = 'complete';
  const ticks = [], writes = [], requests = [];
  const browser = {
    storage:{local:{get:async()=>({}),set:async data=>{stored=data;writes.push(JSON.stringify(data));}}},
    browserAction:{setBadgeText:async()=>{}},
    runtime:{id:'jazztube@local.studio',getURL:()=>studio,sendMessage:async()=>{},
      onMessage:{addListener:fn=>{listener=fn;}},
      connectNative:()=>{native++;throw new Error('No companion');},
      sendNativeMessage:async()=>{native++;throw new Error('No such native application');}},
    tabs:{get:async()=>({id:42,url:currentURL}),sendMessage:async()=>({videoId,title:'Test',sources:{single}})},
    downloads:{download:async args=>{dl=args;requests.push(args);return 58;},
      search:async({id})=>[{id,state,filename:'Test.mp4',fileSize:512,bytesReceived:256,totalBytes:512}],
      cancel:async()=>{state='interrupted';}}
  };
  const ctx=vm.createContext({browser,URL,AbortController,structuredClone,crypto,setTimeout:fn=>ticks.push(fn)});
  for (const file of ['common.js','background.js']) vm.runInContext(read(file),ctx);
  const send = (m,sender={url:studio+'?tab=42'})=>listener({tabId:42,videoId,...m},sender);
  return {send,writes,requests,ticks,get native(){return native;},get jobs(){return stored.jobs;},
    move:()=>{currentURL='https://www.youtube.com/watch?v=XXXXXXXXXXX';},slow:()=>{state='in_progress';}};
}
const start = {action:'start',route:'single',height:360};
test('Direct download works with no companion, omits media URLs from state and distinguishes completion',async()=>{
  const a = app();
  const state = await a.send({action:'state'});
  assert.equal(state.video.sources.single.height,360);
  assert.ok(!JSON.stringify(state).includes('googlevideo'));
  await a.send(start); await wait();
  assert.equal(a.requests[0].url,url);
  assert.equal(a.requests[0].filename,'JazzTube/Test [BaW_jenozKc].mp4');
  assert.equal(a.jobs[0].state,'Saved');
  assert.equal(a.native,0);
  assert.ok(a.writes.every(x=>!x.includes('googlevideo')));
  await a.send({action:'clear'}); assert.equal(a.jobs.length,0);
});
test('Reject page-initiated exports, stale video/quality and incompatible settings',async()=>{
  const a=app();
  assert.equal(await a.send(start,{tab:{id:42},url:tabURL,frameId:0}),undefined);
  await assert.rejects(a.send({...start,height:1080}),/streams changed/);
  await assert.rejects(a.send({...start,prefs:{audio:'flac'}}),/streams changed/);
  a.move();
  await assert.rejects(a.send(start),/video changed/);
  assert.equal(a.requests.length,0);
  assert.equal(a.native,0);
});
test('Active Firefox jobs cancel independently and survive history clearing',async()=>{
  const a=app(); a.slow();
  await a.send(start); await wait();
  await assert.rejects(a.send(start),/already/);
  await a.send({action:'clear'});
  assert.equal(a.jobs.length,1);
  await a.send({action:'cancel',id:a.jobs[0].id});
  await a.ticks.shift()(); await wait();
  assert.equal(a.jobs[0].state,'Cancelled');
  assert.equal(a.native,0);
  assert.match((await a.send({action:'check'})).detail,/cannot find/);
  assert.equal(a.native,1);
});
