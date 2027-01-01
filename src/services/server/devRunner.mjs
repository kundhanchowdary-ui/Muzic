import { spawn } from 'node:child_process';

const api = spawn(process.execPath, ['src/services/server/index.ts'], { stdio: 'inherit' });
const web = spawn('npx', ['vite', '--port', process.env.PORT || '4173'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

const shutdown = () => {
  api.kill();
  web.kill();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
api.on('exit', (code) => {
  if (code && code !== 0) process.exit(code);
});
