'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
require('../extension/common.js');
require('../extension/mp4.js');
const id = 'BaW_jenozKc';
const url = 'https://rr1---sn-example.googlevideo.com/videoplayback?itag=18';
const single = {url,mimeType:'video/mp4; codecs="avc1.42001E, mp4a.40.2"',height:360};
const response = {videoDetails:{videoId:id}, playabilityStatus:{status:'OK'}, streamingData:{formats:[single]}};
const video = {url:url+'0',mimeType:'video/mp4; codecs="avc1.4d401f"',height:720,initRange:{},indexRange:{},contentLength:'1024'};
const audio = {...video,url:url+'1',mimeType:'audio/mp4; codecs="mp4a.40.2"',height:undefined};
test('Firefox selection requires a current, complete, plain HTTPS source', () => {
  assert.equal(Jazz.formats(response,id).single.height,360);
  assert.equal(Jazz.formats(response,'bad'),null);
  assert.equal(Jazz.formats({...response,playabilityStatus:{status:'LOGIN_REQUIRED'}},id),null);
  for (const bad of [url.replace('https','http'),url.replace('.com/','.com.untrusted.test/'),
    url.replace('rr1','a@rr1'),url.replace('videoplayback','other'),url+'&range=0-5',url+'&expire=1',url+'&sq=54','blob:abc']) {
    assert.equal(Jazz.mediaURL(bad),false,bad);
  }
  for (const change of [{signatureCipher:'x'}, {mimeType:'video/mp4'}, {drmFamilies:['X']}, {height:0}]) {
    assert.equal(Jazz.formats({...response,streamingData:{formats:[{...single,...change}]}},id).single,undefined);
  }
  const split = parts => Jazz.formats({...response,streamingData:{formats:[single],adaptiveFormats:parts}},id).pair;
  assert.equal(split([video,audio]).height,720);
  assert.equal(split([video]),undefined);
  assert.equal(split([video,{...audio,contentLength:Jazz.limit}]),undefined);
  assert.equal(split([video,{...audio,audioTrack:{audioIsDefault:false}}]),undefined);
  assert.match(Jazz.filename('..//CON.exe',id,'mp4'),/^JazzTube\/Video \[BaW_jenozKc\]\.mp4$/);
  for (const bad of [new Uint8Array(0),new Uint8Array(8),Uint8Array.of(0,0,1,1,2,3,4,5)])
    assert.throws(() => JazzMP4.merge(bad,bad));
});
test('Firefox muxer interleaves real DASH fragments and preserves both packet streams', {skip:!process.env.JAZZTUBE_FFMPEG}, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'jazz-mux-'));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const render = (file,src,args) => execFileSync(process.env.JAZZTUBE_FFMPEG,['-v','error','-f','lavfi','-i',src,...args,
    '-movflags','+dash+frag_keyframe','-frag_duration','500000',file],{cwd:dir});
  render('v.mp4','testsrc2=s=160x90:r=15:d=2',['-c:v','libx264','-g','8','-bf','0']);
  render('a.mp4','sine=frequency=997:sample_rate=48000:duration=2',['-c:a','aac']);
  const bytes = f => fs.readFileSync(path.join(dir,f));
  const result = JazzMP4.merge(bytes('v.mp4'),bytes('a.mp4'));
  const dest = path.join(dir,'mux.mp4');
  fs.writeFileSync(dest,new Uint8Array(await result.arrayBuffer()));
  const packets = (file,stream) => execFileSync(process.env.JAZZTUBE_FFPROBE,['-v','error','-select_streams',stream,
    '-show_packets','-show_data_hash','SHA256','-show_entries','packet=pts_time,data_hash','-of','csv=p=0',file],{cwd:dir,encoding:'utf8'});
  for (const stream of ['v','a']) {
    const source = packets(stream+'.mp4',stream);
    assert.ok(source.includes('SHA256'));
    assert.equal(packets(dest,stream),source);
  }
  execFileSync(process.env.JAZZTUBE_FFMPEG,['-v','error','-xerror','-i',dest,'-map','0:v','-map','0:a','-f','null','-']);
});
