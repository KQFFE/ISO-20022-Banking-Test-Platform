const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const LLMFailureReporter = require('./llm-failure-reporter');

function setup(t, options = {}) {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'llm-reporter-'));
  t.after(() => fs.rmSync(outputDir, { recursive: true, force: true }));
  const reporter = new LLMFailureReporter({ outputDir, ...options });
  const readReport = () => JSON.parse(fs.readFileSync(
    path.join(outputDir, 'llm-analysis-report.json'), 'utf8'
  ));
  return { reporter, readReport };
}

test('captures Playwright output and waits for analysis before writing the report', async (t) => {
  const { reporter, readReport } = setup(t);
  let resolveResponse;
  const response = new Promise((resolve) => { resolveResponse = resolve; });
  let request;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    request = { url, options };
    return response;
  });

  reporter.onTestEnd(
    { title: 'synthetic failure', location: { file: 'sample.spec.js', line: 12 } },
    {
      status: 'failed',
      errors: [{ message: `waiting for locator('[data-testid="missing"]')`, stack: 'synthetic stack' }],
      stdout: [Buffer.from('navigated to "http://localhost:3000/page"')],
      duration: 123,
    }
  );
  const completion = reporter.onEnd({});
  assert.equal(fs.existsSync(path.join(reporter.options.outputDir, 'llm-analysis-report.json')), false);
  assert.equal(request.url, 'http://localhost:8000/api/test/analyze-failure');
  assert.ok(request.options.signal);
  const submitted = JSON.parse(request.options.body);
  assert.equal(submitted.selector, '[data-testid="missing"]');
  assert.equal(submitted.page_url, 'http://localhost:3000/page');
  resolveResponse({ ok: true, json: async () => ({ success: true, analysis: { root_cause: 'synthetic' } }) });
  await completion;
  const report = readReport();
  assert.equal(report.totalFailures, 1);
  assert.equal(report.failures[0].llm_analysis.analysis.root_cause, 'synthetic');
});

test('records failures when analysis is disabled or the API is unavailable', async (t) => {
  const { reporter, readReport } = setup(t, { enableAnalysis: false });
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('unexpected request');
  });
  const failure = { status: 'failed', errors: [{ message: 'assertion failed' }], stdout: [], duration: 1 };
  reporter.onTestEnd({ title: 'synthetic failure', location: {} }, failure);
  await reporter.onEnd({});
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal(readReport().failures[0].llm_analysis, null);

  reporter.onBegin();
  reporter.options.enableAnalysis = true;
  reporter.onTestEnd({ title: 'synthetic failure', location: {} }, failure);
  await reporter.onEnd({});
  assert.equal(readReport().failures[0].llm_analysis, null);

  reporter.onBegin();
  await reporter.onEnd({});
  assert.equal(readReport().totalFailures, 0);
});

test('captures timeouts and unexpected passes but ignores expected failures', async (t) => {
  const { reporter, readReport } = setup(t, { enableAnalysis: false });
  const result = { status: 'timedOut', errors: [{ message: 'Test timeout' }], stdout: [], duration: 1 };
  reporter.onTestEnd({ title: 'timeout', expectedStatus: 'passed', location: {} }, result);
  reporter.onTestEnd(
    { title: 'expected failure', expectedStatus: 'failed', location: {} },
    { ...result, status: 'failed' }
  );
  reporter.onTestEnd(
    { title: 'unexpected pass', expectedStatus: 'failed', location: {} },
    { ...result, status: 'passed', errors: [] }
  );
  await reporter.onEnd({});
  assert.equal(readReport().totalFailures, 2);
  assert.equal(readReport().failures[0].status, 'timedOut');
  assert.match(readReport().failures[1].error_message, /passed unexpectedly/);
});

test('bounds analysis requests and still writes a report on timeout', async (t) => {
  const { reporter, readReport } = setup(t, { timeoutMs: 50 });
  t.mock.method(globalThis, 'fetch', (url, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new Error('analysis timed out')));
  }));
  reporter.onTestEnd(
    { title: 'synthetic failure', location: {} },
    { status: 'failed', errors: [{ message: 'failure' }], stdout: [], duration: 1 }
  );
  const keepAlive = setTimeout(() => {}, 1000);
  const started = Date.now();
  try {
    await reporter.onEnd({});
  } finally {
    clearTimeout(keepAlive);
  }
  assert.ok(Date.now() - started < 1000);
  assert.equal(readReport().failures[0].llm_analysis, null);
});

test('real Playwright failure reaches the local analysis endpoint and JSON report', { timeout: 30000 }, async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'llm-reporter-e2e-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  let submitted;
  const server = http.createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
      submitted = JSON.parse(body);
      setTimeout(() => {
        response.writeHead(200, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ success: true, analysis: { root_cause: 'synthetic result' } }));
      }, 100);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const fixture = path.resolve(__dirname, '..', 'e2e', 'test-fixtures.js');
  const reporter = path.resolve(__dirname, 'llm-failure-reporter.js');
  const outputDir = path.join(directory, 'report');
  fs.writeFileSync(path.join(directory, 'playwright.config.js'), `
    module.exports = {
      testDir: ${JSON.stringify(directory)},
      reporter: [['line'], [${JSON.stringify(reporter)}, {
        apiEndpoint: 'http://127.0.0.1:${server.address().port}',
        outputDir: ${JSON.stringify(outputDir)},
      }]],
      use: { browserName: 'chromium' },
    };
  `);
  fs.writeFileSync(path.join(directory, 'synthetic.spec.js'), `
    const { test, expect } = require(${JSON.stringify(fixture)});
    test('synthetic failure', async ({ page }) => {
      await page.setContent('<title>Synthetic page</title><main><button>Example</button></main>');
      await expect(page.locator('[data-testid="missing"]')).toBeVisible({ timeout: 200 });
    });
  `);
  const child = spawn(process.execPath, [
    require.resolve('@playwright/test/cli'),
    'test',
    '--config',
    path.join(directory, 'playwright.config.js'),
  ], { cwd: directory, env: { ...process.env, CI: '1' } });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  const exitCode = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', resolve);
  });
  assert.equal(exitCode, 1, output);
  assert.ok(submitted, output);
  assert.equal(submitted.selector, '[data-testid="missing"]');
  assert.equal(submitted.page_title, 'Synthetic page');
  assert.equal(submitted.dom_context.button, 1);
  const report = JSON.parse(fs.readFileSync(path.join(outputDir, 'llm-analysis-report.json'), 'utf8'));
  assert.equal(report.totalFailures, 1);
  assert.equal(report.failures[0].llm_analysis.analysis.root_cause, 'synthetic result');
});
