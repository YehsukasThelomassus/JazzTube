'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../extension/preserve.js');
const A=globalThis.Preservation,id='Example_001';
test('Listed holdings and observed availability stay independent',()=>{
  const r={copies:null,seeds:0,seen:100,watch:true};
  assert.equal(A.assess(r,100).urgency,null);
  assert.equal(A.assess(r,100).alert,true);
  assert.equal(A.assess(r,86400100).alert,false);
  assert.equal(A.assess({...r,seen:101},100).seeds,null);
  assert.equal(A.assess({copies:3,only:true,recent:true}).urgency,2);
  assert.equal(A.assess({copies:0}).urgency,2);
  assert.equal(A.assess({copies:3}).urgency,0);
});
test('Catalogue transfer never grants rights or adopts watches, filenames or hashes',()=>{
  const r={id,title:'Example',copies:1,rights:true,reference:'x',watch:true,file:'a',seeds:0};
  assert.deepEqual(A.catalogue({schema:1,records:[r]}),[{id,title:'Example',copies:1,only:false,recent:false}]);
  for(const records of [[r,r],[{...r,id:'bad'}],[{...r,copies:-1}],Array(501).fill(r)])
    assert.throws(()=>A.catalogue({schema:1,records}));
});
test('Torrent hashes are reproducible and contain no original file name or tracker',async()=>{
  const f=new File(['hi'],'fixture.mp4'), v=await A.fingerprint(f,id);
  const bytes=Buffer.from(await v.torrent.arrayBuffer()), str=bytes.toString('latin1');
  assert.match(str,/^d4:infod6:lengthi2e4:name27:performance-Example_001.mp4/);
  assert.doesNotMatch(str,/fixture|announce|tracker/);
  const hash=(alg,b)=>require('node:crypto').createHash(alg).update(b).digest();
  assert.equal(v.hash,hash('sha1',bytes.subarray(7,-1)).toString('hex'));
  assert.equal(v.root,hash('sha256',hash('sha256','hi')).toString('hex'));
  const other=await A.fingerprint(new File(['hi'],'other.mp4'),id);
  assert.equal(other.hash,v.hash);
  assert.notEqual((await A.fingerprint(new File(['ho'],'other.mp4'),id)).root,v.root);
  await assert.rejects(A.fingerprint(new File(['hi'],'other.exe'),id));
});
