'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const media = require('../companion/media.cjs');
const { run } = require('../companion/process.cjs');
const spec = {videoId:'BaW_jenozKc',target:1080,engine:'auto',lanes:8,audio:'flac'};
const sdr = {width:640,height:360,pix_fmt:'yuv420p'};
test('Allow only video IDs and supported settings', () => {
  assert.deepEqual(media.validateRequest(spec), spec);
  for (const other of [{videoId:'file:///etc/test'}, {lanes:99},{target:-1},{audio:'shell'}, {engine:'else'}])
    assert.throws(() => media.validateRequest({...spec,...other}));
});
test('Target geometry handles portrait, anamorphic, source-size and HDR', () => {
  assert.equal(media.videoPlan(sdr,1080).w,1920);
  assert.deepEqual(media.videoPlan({...sdr,width:360,height:640},2160),{w:2160,h:3840,ratio:6});
  assert.equal(media.videoPlan({...sdr,width:720,height:576,sample_aspect_ratio:'16:15'},1080).w,1440);
  assert.match(media.videoPlan(sdr,0).reason,/Source/);
  assert.match(media.videoPlan({...sdr,width:4096,height:2160},1080).reason,/already/);
  assert.match(media.videoPlan({...sdr,color_transfer:'smpte2084'},1080).reason,/HDR/);
  assert.match(media.videoPlan({...sdr,side_data_list:[{rotation:90}]},1080).reason,/rotation/);
});
test('Concurrent publishing preserves existing exports', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'jazztube-publish-'));
  t.after(() => fs.rm(dir,{recursive:true,force:true}));
  const src = path.join(dir,'source.mkv'); await fs.writeFile(src,'original');
  const files = await Promise.all([media.publish(src,dir,'Video'),media.publish(src,dir,'Video')]);
  assert.equal(new Set(files).size,2);
  assert.equal(await fs.readFile(files[1],'utf8'),'original');
});
test('Actual encodes preserve audio packets, provide FLAC, and keep frame timing', {skip:!process.env.JAZZTUBE_FFMPEG}, async t => {
  const tools = {ffmpeg:process.env.JAZZTUBE_FFMPEG,ffprobe:process.env.JAZZTUBE_FFPROBE};
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'jazztube-media-'));
  t.after(() => fs.rm(dir,{recursive:true,force:true}));
  const source = path.join(dir,'source.mkv');
  const signal = new AbortController().signal;
  await run(tools.ffmpeg,['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=s=320x180:r=15:d=0.8',
    '-f','lavfi','-i','sine=frequency=997:sample_rate=48000:duration=0.8','-vf',"select='not(eq(n,4))'",'-fps_mode','vfr',
    '-c:v','libx264','-c:a','libopus',source]);
  const info = await media.inspect(tools,source,signal);
  const aPackets = async file => run(tools.ffprobe,['-v','error','-select_streams','a:0','-show_packets','-show_data_hash','SHA256',
    '-show_entries','packet=data_hash','-of','csv=p=0',file],{capture:true});
  const times = async file => (await run(tools.ffprobe,['-v','error','-select_streams','v:0','-show_packets',
    '-show_entries','packet=pts_time','-of','csv=p=0',file], {capture:true})).trim().split('\n').map(Number).sort((a,b)=>a-b);
  const audioHash = await aPackets(source), originalTimes = await times(source);
  const copy = await media.enhance(tools,{...spec,target:0,audio:'original'},source,dir,info,signal,()=>{});
  assert.equal(copy.file,source);
  for (const mode of ['cpu','auto','artcnn']) {
    const result = await media.enhance(tools,{...spec,engine:mode},source,dir,info,signal,()=>{});
    const out = await media.inspect(tools,result.file,signal);
    assert.deepEqual([out.video.width,out.video.height],[1920,1080]);
    assert.deepEqual(out.audio.map(a=>[a.codec_name,a.sample_rate]),[['opus','48000'],['flac','96000']]);
    assert.equal(out.audio[0].disposition.default,1);
    assert.equal(out.audio[1].disposition.default,0);
    assert.equal(Number(out.audio[1].bits_per_raw_sample),24);
    assert.equal(await aPackets(result.file),audioHash);
    const targetTimes = await times(result.file);
    assert.equal(targetTimes.length,originalTimes.length);
    originalTimes.forEach((v,i)=>assert.ok(Math.abs((v-originalTimes[0])-(targetTimes[i]-targetTimes[0])) < 0.002));
    t.diagnostic(mode + ' used ' + result.note);
    if (/^(FSRCNNX|ArtCNN)/.test(result.note)) {
      const art = result.note.startsWith('ArtCNN');
      const args = media.renderArgs(source, 'unused.mkv', info, media.videoPlan(info.video,1080), art ? 'artcnn' : 'gpu', false);
      const filter = args[args.indexOf('-vf') + 1];
      const hashFrame = vf => run(tools.ffmpeg,['-hide_banner','-loglevel','error','-init_hw_device','vulkan=jt',
        '-filter_hw_device','jt','-i',source,'-vf',vf,'-frames:v','1','-an','-f','framemd5','-'],
        {cwd:path.resolve(__dirname,'../companion'),capture:true});
      assert.notEqual(await hashFrame(filter), await hashFrame(filter.replace(/:custom_shader_path=\w+\.glsl/,'')));
    }
  }
  const alternate = await media.enhance(tools,{...spec,target:0},source,dir,info,signal,()=>{});
  assert.equal((await media.inspect(tools,alternate.file,signal)).video.codec_name,info.video.codec_name);
});

