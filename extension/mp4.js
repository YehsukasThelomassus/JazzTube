'use strict';
// A narrow, lossless muxer for two self-contained, unencrypted, fragmented
// MP4 files. Reject other layouts. No codec, scripts or external data loaded.
globalThis.JazzMP4 = (() => {
  function check(condition) {
    if (!condition) throw new Error('Unsupported MP4 layout. Choose a single file or Best MKV.');
  }
  function boxes(bytes, offset = 0) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const list = [];
    while (offset < bytes.length) {
      check(offset + 8 <= bytes.length && list.length < 20000);
      const n = view.getUint32(offset);
      check(n >= 8 && offset + n <= bytes.length);
      const name = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
      const data = bytes.subarray(offset, offset + n);
      const dv = new DataView(data.buffer, data.byteOffset, n);
      list.push({ name, data, dv, offset,
        flags: () => dv.getUint32(8) & 0xffffff,
        get: i => dv.getUint32(i), set: (i,v) => dv.setUint32(i,v),
        children: () => boxes(data,8) });
      offset += n;
    }
    return list;
  }
  function one(list, name) {
    const found = list.filter(b => b.name === name);
    check(found.length === 1);
    return found[0];
  }
  function box(name, ...parts) {
    const head = new Uint8Array(8);
    new DataView(head.buffer).setUint32(0, parts.reduce((s,p) => s + p.size,8));
    head.set(new TextEncoder().encode(name),4);
    return new Blob([head,...parts]);
  }
  function clockOffset(b) {
    check(b.data[8] <= 1);
    return b.data[8] ? 28 : 20;
  }
  function parse(bytes, id) {
    const top = boxes(bytes);
    const moov = one(top,'moov').children();
    const movie = one(moov,'mvhd');
    const track = one(moov,'trak');
    const tk = one(track.children(),'tkhd');
    const old = tk.get(clockOffset(tk));
    const mdia = one(track.children(),'mdia').children();
    const clock = one(mdia,'mdhd');
    const scale = clock.get(clockOffset(clock));
    check(scale && one(mdia,'hdlr').get(16) === (id === 1 ? 0x76696465 : 0x736f756e));
    const minf = one(mdia,'minf').children();
    const dref = one(one(minf,'dinf').children(),'dref');
    const refs = boxes(dref.data,16);
    check(refs.length === 1 && one(refs,'url ').flags() === 1);
    const stsd = one(one(minf,'stbl').children(),'stsd');
    const codecs = boxes(stsd.data,16);
    check(codecs.length === 1 && one(codecs,id === 1 ? 'avc1' : 'mp4a').dv.getUint16(14) === 1);
    const trex = one(one(moov,'mvex').children(),'trex');
    check(trex.get(12) === old && ![...top,...moov].some(b => b.name === 'pssh'));
    tk.set(clockOffset(tk),id);
    trex.set(12,id);
    movie.set(movie.data.length-4,3);
    const fragments = [];
    for (let i=0; i<top.length; i++) {
      const moof = top[i];
      if (moof.name !== 'moof') {
        check(['ftyp','moov','sidx','free','styp','mfra','skip'].includes(moof.name));
        continue;
      }
      const mdat = top[++i];
      check(mdat?.name === 'mdat' && mdat.data.length > 8);
      const children = moof.children();
      const seq = one(children,'mfhd');
      const traf = one(children,'traf').children();
      check(!traf.some(b => ['senc','saio','saiz'].includes(b.name)));
      const tfhd = one(traf,'tfhd');
      check(tfhd.get(12) === old);
      tfhd.set(12,id);
      const absolute = tfhd.flags() & 1;
      if (absolute) check(tfhd.dv.getBigUint64(16) === BigInt(moof.offset));
      const trun = one(traf,'trun');
      check((trun.flags() & 1) && trun.get(12) && trun.get(16) === moof.data.length + 8);
      const tfdt = one(traf,'tfdt');
      const ticks = tfdt.data[8] === 1 ? Number(tfdt.dv.getBigUint64(12)) : tfdt.get(12);
      const time = ticks / scale;
      check(Number.isSafeInteger(ticks) && (!fragments.length || time > fragments.at(-1).time));
      fragments.push({time,moof,mdat,seq,tfhd,absolute});
    }
    check(fragments.length);
    return {ftyp:one(top,'ftyp'), movie, track, trex, fragments, timescale:movie.get(clockOffset(movie))};
  }
  // Only track and edit durations use movie time. Media clocks stay intact.
  function rescale(track, from, to) {
    function convert(box, offset, wide) {
      const old = wide ? box.dv.getBigUint64(offset) : BigInt(box.get(offset));
      if (old === (wide ? 0xffffffffffffffffn : 0xffffffffn)) return;
      const value = (old * BigInt(to) + (BigInt(from) / 2n)) / BigInt(from);
      check(value < (wide ? 0xffffffffffffffffn : 0xffffffffn));
      if (wide) box.dv.setBigUint64(offset,value);
      else box.set(offset,Number(value));
    }
    const header = one(track.children(),'tkhd');
    convert(header,clockOffset(header)+8,header.data[8] === 1);
    for (const edit of track.children().filter(b => b.name === 'edts')) {
      const list = one(edit.children(),'elst'), wide = list.data[8] === 1;
      const count = list.get(12), step = wide ? 20 : 12;
      check(list.data[8] <= 1 && count < 1000 && 16 + count * step === list.data.length);
      for (let i=0; i<count; i++) convert(list,16+i*step,wide);
    }
  }
  function merge(video,audio) {
    check(video.length + audio.length <= Jazz.limit);
    const v = parse(video,1), a = parse(audio,2);
    check(v.timescale && a.timescale &&
      Math.abs(v.fragments[0].time - a.fragments[0].time) < 0.5);
    if (v.timescale !== a.timescale) rescale(a.track,a.timescale,v.timescale);
    const wrap = b => new Blob([b.data]);
    const mvex = box('mvex',wrap(v.trex),wrap(a.trex));
    const movie = box('moov',wrap(v.movie),wrap(v.track),wrap(a.track),mvex);
    const parts = [v.ftyp.data, movie];
    let offset = movie.size + v.ftyp.data.length, index = 1;
    for (const f of [...v.fragments,...a.fragments].sort((x,y) => x.time - y.time)) {
      f.seq.set(12,index++);
      if (f.absolute) f.tfhd.dv.setBigUint64(16, BigInt(offset));
      parts.push(f.moof.data, f.mdat.data);
      offset += f.moof.data.length + f.mdat.data.length;
    }
    return new Blob(parts,{type:'video/mp4'});
  }
  return Object.freeze({merge});
})();
