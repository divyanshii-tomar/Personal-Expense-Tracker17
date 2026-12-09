import fs from 'node:fs';
import { spawn } from 'node:child_process';

if (fs.existsSync('.env') && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile('.env');
  } catch {
    // Ignore malformed .env lines
  }
}

const serverProc = spawn('node', ['server/index.mjs'], {
  stdio: 'inherit',
  shell: false,
});

const viteCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const clientProc = spawn(viteCmd, ['vite', '--host', '127.0.0.1', '--port', '5173'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

function shutdown() {
  serverProc.kill();
  clientProc.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
serverProc.on('exit', (code) => {
  if (code && code !== 0) shutdown();
});
clientProc.on('exit', (code) => {
  if (code && code !== 0) shutdown();
});
