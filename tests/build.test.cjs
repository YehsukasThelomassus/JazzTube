'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const script = path.join(root, 'scripts', 'build.cjs');

test('distribution kit excludes machine-specific native companion files', { skip: !fs.existsSync(script) }, () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'jazztube-build-'));
  try {
    for (const dir of ['scripts', 'extension', 'companion', 'licenses', 'tests']) {
      fs.mkdirSync(path.join(temp, dir));
    }
    fs.copyFileSync(script, path.join(temp, 'scripts', 'build.cjs'));
    for (const file of ['README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'CHANGELOG.md', 'COMPANION.md', 'install.cjs', 'Install JazzTube.cmd']) {
      fs.writeFileSync(path.join(temp, file), '');
    }
    for (const file of ['package.json', 'extension/manifest.json']) {
      fs.writeFileSync(path.join(temp, file), JSON.stringify({ version: '1.0.0' }));
    }
    for (const file of ['host.cjs', 'process.cjs', 'media.cjs', 'fsrcnnx.glsl', 'artcnn.glsl', 'config.json', 'launch.bat', 'launch.sh', 'unexpected.txt']) {
      fs.writeFileSync(path.join(temp, 'companion', file), 'fixture');
    }
    const result = spawnSync(process.execPath, [path.join(temp, 'scripts', 'build.cjs')], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const archive = fs.readFileSync(path.join(temp, 'dist', 'JazzTube-1.0.0.zip'));
    for (const file of ['config.json', 'launch.bat', 'launch.sh', 'unexpected.txt']) {
      assert.equal(archive.includes(Buffer.from('companion/' + file)), false, file);
    }
    for (const file of ['host.cjs', 'process.cjs', 'media.cjs', 'fsrcnnx.glsl', 'artcnn.glsl']) {
      assert.equal(archive.includes(Buffer.from('companion/' + file)), true, file);
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
