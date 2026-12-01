const fs = require('node:fs');
const path = require('node:path');
const childProcess = require('node:child_process');

function run(command, args, cwd) {
  const result = childProcess.spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (result.error) throw new Error(`Could not run ${command}: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${command} failed with exit code ${result.status}.`);
}

function setup(root = path.resolve(__dirname, '..')) {
  if (!process.env.npm_execpath) throw new Error('Run setup through npm install.');
  const backend = path.join(root, 'backend');
  const frontend = path.join(root, 'frontend');
  const venv = path.join(backend, 'venv');
  const python = path.join(venv, process.platform === 'win32' ? 'Scripts' : 'bin',
    process.platform === 'win32' ? 'python.exe' : 'python');
  const versionCheck = 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)';

  if (!fs.existsSync(python)) {
    if (fs.existsSync(venv)) throw new Error('backend/venv is incomplete; repair it before running npm install.');
    const candidates = process.platform === 'win32'
      ? [['py', '-3'], ['python']]
      : [['python3'], ['python']];
    const found = candidates.find(([command, ...prefix]) => {
      const result = childProcess.spawnSync(command, [...prefix, '-c', versionCheck], { stdio: 'ignore' });
      return !result.error && result.status === 0;
    });
    if (!found) throw new Error('Python 3.9 or newer is required. Install it and rerun npm install.');
    const [command, ...prefix] = found;
    console.log('Creating backend virtual environment...');
    run(command, [...prefix, '-m', 'venv', venv], root);
  }

  const version = childProcess.spawnSync(python, ['-c', versionCheck], { stdio: 'ignore' });
  if (version.error || version.status !== 0) {
    throw new Error('The backend virtual environment must use a working Python 3.9 or newer.');
  }

  console.log('Installing backend requirements...');
  run(python, ['-m', 'pip', 'install', '-r', path.join(backend, 'requirements.txt')], backend);

  console.log('Installing frontend dependencies...');
  run(process.execPath, [process.env.npm_execpath, 'install', '--prefix', frontend, '--include=dev'], root);

  console.log('Installing Playwright browsers...');
  const playwright = path.join(frontend, 'node_modules', '@playwright', 'test', 'cli.js');
  run(process.execPath, [playwright, 'install'], frontend);

  console.log('Applying migrations to the configured backend database...');
  run(python, ['-m', 'alembic', 'upgrade', 'head'], backend);
}

if (require.main === module) {
  try {
    setup();
  } catch (error) {
    console.error(`Setup failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { setup };
