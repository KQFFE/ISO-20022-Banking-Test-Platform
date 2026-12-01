const { test } = require('node:test');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setup } = require('./setup');

function project(t, hasVenv = true) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'npm-setup-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'backend'), { recursive: true });
  if (hasVenv) {
    const scripts = path.join(root, 'backend', 'venv', process.platform === 'win32' ? 'Scripts' : 'bin');
    fs.mkdirSync(scripts, { recursive: true });
    fs.writeFileSync(path.join(scripts, process.platform === 'win32' ? 'python.exe' : 'python'), '');
  }
  const previous = process.env.npm_execpath;
  process.env.npm_execpath = 'npm-cli.js';
  t.after(() => {
    if (previous === undefined) delete process.env.npm_execpath;
    else process.env.npm_execpath = previous;
  });
  return root;
}

test('creates a missing venv, installs dependencies and migrates', (t) => {
  const root = project(t, false);
  const calls = [];
  t.mock.method(childProcess, 'spawnSync', (command, args) => {
    calls.push({ command, args });
    return { status: 0 };
  });
  setup(root);
  assert.ok(calls.some(({ args }) => args.includes('venv')));
  const pip = calls.findIndex(({ args }) => args.includes('pip'));
  const npm = calls.findIndex(({ args }) => args.includes('npm-cli.js'));
  const browsers = calls.findIndex(({ args }) => args.some((arg) => arg.endsWith('cli.js') && arg !== 'npm-cli.js'));
  const migration = calls.findIndex(({ args }) => args.includes('alembic'));
  assert.ok(pip >= 0 && npm > pip && browsers > npm && migration > browsers);
});

test('stops without migrating when frontend installation fails', (t) => {
  const root = project(t);
  const calls = [];
  t.mock.method(childProcess, 'spawnSync', (command, args) => {
    calls.push(args);
    return { status: args.includes('npm-cli.js') ? 1 : 0 };
  });
  assert.throws(() => setup(root), /failed with exit code 1/);
  assert.equal(calls.some((args) => args.includes('alembic')), false);
});

test('reports when Python is missing instead of creating a broken venv', (t) => {
  const root = project(t, false);
  t.mock.method(childProcess, 'spawnSync', () => ({ status: 1 }));
  assert.throws(() => setup(root), /Python 3\.9 or newer is required/);
});
