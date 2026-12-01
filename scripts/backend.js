const path = require('node:path');
const { spawn } = require('node:child_process');

const backend = path.resolve(__dirname, '..', 'backend');
const python = path.join(backend, 'venv', process.platform === 'win32' ? 'Scripts' : 'bin',
  process.platform === 'win32' ? 'python.exe' : 'python');
const server = spawn(python, ['-m', 'uvicorn', 'app.main:app', '--reload', '--port', '8000'], {
  cwd: backend,
  stdio: 'inherit',
});

server.on('error', (error) => {
  console.error(`Could not start backend: ${error.message}. Run npm install first.`);
  process.exitCode = 1;
});
server.on('exit', (code, signal) => {
  if (signal) console.error(`Backend server stopped by ${signal}.`);
  process.exitCode = code === null ? 1 : code;
});
