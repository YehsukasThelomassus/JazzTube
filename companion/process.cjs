'use strict';
const { spawn } = require('node:child_process');
const readline = require('node:readline');
const path = require('node:path');
const cancelled = () => new Error('Cancelled');

function run(file, args, { cwd, signal, line, capture = false, env = process.env } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(cancelled());
    const child = spawn(file, args, { cwd, env, windowsHide: true, shell: false,
      detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let diagnostic = '';
    const stop = () => {
      if (!child.pid || child.exitCode !== null) return;
      if (process.platform === 'win32') {
        const killer = spawn(path.join(process.env.SystemRoot, 'System32', 'taskkill.exe'),
          ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
        killer.on('error', () => child.kill());
      } else {
        try { process.kill(-child.pid, 'SIGTERM'); } catch { child.kill('SIGTERM'); }
      }
    };
    signal?.addEventListener('abort', stop, { once: true });
    for (const [stream, stderr] of [[child.stdout, false], [child.stderr, true]]) {
      const reader = readline.createInterface({ input: stream, crlfDelay: Infinity });
      reader.on('line', value => {
        if (stderr) diagnostic = (diagnostic + '\n' + value).slice(-6000);
        else if (capture) output = (output + value + '\n').slice(-2_000_000);
        if (line) line(value, stderr);
      });
    }
    child.on('error', reject);
    child.on('close', (code) => {
      signal?.removeEventListener('abort', stop);
      if (signal?.aborted) return reject(cancelled());
      if (code === 0) return resolve(output);
      const lines = diagnostic.trim().split('\n');
      const meaningful = lines.findLast(s => /ERROR:|Error initializing|Cannot find|not found|Unknown (encoder|filter)|No space left/i.test(s));
      reject(new Error((meaningful || lines.slice(-3).join(' ') || path.basename(file) + ' exited with code ' + code)
        .replace(/https?:\/\/\S+/gi, '[URL]').slice(0, 420)));
    });
  });
}
module.exports = { run, cancelled };

