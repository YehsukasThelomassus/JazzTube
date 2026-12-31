'use strict';
// Builds dist/JazzTube.xpi and the distributable kit dist/JazzTube-<version>.zip.
// Uses only Node built-ins (Node 22.2+ for zlib.crc32). Output is deterministic:
// entries are sorted and carry a fixed timestamp, so identical sources give identical archives.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'extension', 'manifest.json'), 'utf8'));
const version = manifest.version;
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (pkg.version !== version) throw new Error('package.json version ' + pkg.version + ' differs from manifest.json ' + version);

const DOS_TIME = 0;            // 00:00:00
const DOS_DATE = (2026 - 1980) << 9 | 1 << 5 | 1; // 2026-01-01

function zip(entries) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const deflated = zlib.deflateRawSync(data, { level: 9 });
    const stored = deflated.length >= data.length;
    const body = stored ? data : deflated;
    const crc = zlib.crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);           // UTF-8 names
    header.writeUInt16LE(stored ? 0 : 8, 8);
    header.writeUInt16LE(DOS_TIME, 10);
    header.writeUInt16LE(DOS_DATE, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(body.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    header.writeUInt16LE(0, 28);
    locals.push(header, nameBuf, body);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(stored ? 0 : 8, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += header.length + nameBuf.length + body.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

function walk(dir, prefix = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = prefix + entry.name;
    if (entry.isDirectory()) out.push(...walk(full, rel + '/'));
    else if (entry.isFile()) out.push({ name: rel, data: fs.readFileSync(full) });
    else throw new Error('Refusing to package non-regular file: ' + rel);
  }
  return out;
}
const sorted = list => list.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

fs.mkdirSync(dist, { recursive: true });
// Keep the Windows launcher byte-identical across LF and CRLF checkouts.
const readKit = name => name.endsWith('.cmd') ?
  Buffer.from(fs.readFileSync(path.join(root,name),'utf8').replace(/\r?\n/g,'\r\n')) :
  fs.readFileSync(path.join(root,name));
const kitFiles = ['scripts/build.cjs', 'package.json', 'COMPANION.md', 'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'CHANGELOG.md', 'install.cjs', 'Install JazzTube.cmd'];
const nativeFiles = [
  // Never package machine-specific native host configuration or launchers.
  ...['host.cjs', 'process.cjs', 'media.cjs', 'fsrcnnx.glsl', 'artcnn.glsl'].map(file => {
    const name = 'companion/' + file;
    const full = path.join(root, name);
    if (!fs.lstatSync(full).isFile()) throw new Error('Refusing to package non-regular file: ' + name);
    return { name, data: fs.readFileSync(full) };
  }),
];
const companionZip = zip(sorted([
  ...nativeFiles,
  ...walk(path.join(root, 'licenses'), 'licenses/'),
  ...['install.cjs', 'Install JazzTube.cmd'].map(name => ({name, data: readKit(name)})),
  {name: 'README.md', data: fs.readFileSync(path.join(root, 'COMPANION.md'))}
]));
const xpi = zip(sorted([
  ...walk(path.join(root, 'extension')),
  {name: 'setup/JazzTube-Companion.zip', data: companionZip}
]));
fs.writeFileSync(path.join(dist, 'JazzTube.xpi'), xpi);
const kit = [
  ...kitFiles.map(name => ({ name, data: readKit(name) })),
  ...nativeFiles,
  ...walk(path.join(root, 'extension'), 'extension/'),
  ...walk(path.join(root, 'licenses'), 'licenses/'),
  ...walk(path.join(root, 'tests'), 'tests/'),
  { name: 'JazzTube.xpi', data: xpi }
];
fs.writeFileSync(path.join(dist, 'JazzTube-' + version + '-source.zip'), zip(sorted(kit.filter(e => e.name !== 'JazzTube.xpi'))));
const kitName = 'JazzTube-' + version + '.zip';
const kitZip = zip(sorted(kit));
fs.writeFileSync(path.join(dist, kitName), kitZip);

const sums = [['JazzTube.xpi', xpi], [kitName, kitZip]]
  .map(([name, data]) => crypto.createHash('sha256').update(data).digest('hex') + '  ' + name).join('\n') + '\n';
fs.writeFileSync(path.join(dist, 'SHA256SUMS.txt'), sums);
process.stdout.write(sums);
