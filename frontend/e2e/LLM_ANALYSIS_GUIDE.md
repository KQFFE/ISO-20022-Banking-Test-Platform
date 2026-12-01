# LLM Failure Analysis Guide

The Playwright reporter records unexpected failures and timeouts and requests
diagnosis from the backend. Claude suggests fixes; a developer must review and
apply them. The reporter writes `frontend/test-results/llm-analysis/llm-analysis-report.json`
even when analysis is disabled or unavailable.

## Data and cost

With a configured API key, test names, failure messages, stack traces, selectors,
page URLs and titles, and DOM tag counts are sent to Anthropic. Raw HTML is not
captured by the failure fixture. Use synthetic data only and review what failures
can expose before enabling analysis. Real requests may incur charges.

## Setup

1. Install the backend and frontend dependencies as described in the
   [README](../../README.md).
2. Copy the root `.env.example` to `backend/.env`, without overwriting an
   existing configuration. Set `ANTHROPIC_API_KEY` and `CLAUDE_MODEL` using
   straight quotes. Never put credentials in `.env.example`.
3. Start the backend and frontend in separate terminals.

The backend starts without a key, but `POST /api/test/analyze-failure` returns
HTTP 503 until one is configured. A provider model-not-found (404) response
produces an explicitly marked mock analysis. Other provider errors are reported
as errors. Successful analysis requests and token usage are logged at INFO;
use the provider dashboard for authoritative usage and costs.

## Run the intentional POC

From `frontend`, in PowerShell:

```powershell
$env:RUN_LLM_POC = "1"
npx playwright test poc-llm-analysis.spec.js
Remove-Item Env:\RUN_LLM_POC
```

The test intentionally fails and exits nonzero. Its report contains the
captured selector, context, and, when available, the backend response under
`failures[].llm_analysis`. Normal Playwright runs skip the POC. Do not override
the configured reporter with `--reporter`, or the LLM reporter will not run.

Requests are made concurrently with an eight-second timeout. The reporter waits
for pending requests before writing the JSON report; failed requests produce a
warning and leave `llm_analysis` as `null`. Page context consists of the URL,
title, and counts of selected HTML tags; selectors are extracted on a best-effort
basis.

New E2E specs should import `test` and `expect` from `./test-fixtures` so their
failures include page context. Tests using Playwright's standard fixture still
produce a failure record, but without that context.

## Disable provider requests

The reporter can record failures without contacting the backend:

```powershell
$env:DISABLE_LLM_ANALYSIS = "true"
npx playwright test
Remove-Item Env:\DISABLE_LLM_ANALYSIS
```

To choose another report directory, set `LLM_ANALYSIS_OUTPUT_DIR` before running
Playwright. CI does not configure a provider key. Its regression tests use
synthetic failures and a local mock endpoint.

## Regression tests

From `frontend`, after installing Playwright Chromium:

```powershell
node --test reporters\llm-failure-reporter.test.js
```

From `backend`, in the activated venv:

```powershell
python -m pytest tests\test_test_analysis.py
```

These tests do not call Claude.

## Troubleshooting

- **401:** Verify the API key and use straight, not curly, quotes in `.env`.
  Existing environment variables take precedence over `.env`.
- **503:** Set `ANTHROPIC_API_KEY` in `backend/.env` or the backend environment,
  then restart the backend.
- **Connection warning or `null` analysis:** Check that the backend is running
  on port 8000, the provider is reachable, and the request finishes within the
  reporter's timeout.
- **Mock analysis:** Check `CLAUDE_MODEL` and account access; a model-not-found
  response is marked `[MOCK RESPONSE]`.
- **No JSON report:** Confirm the configured reporter was not overridden and
  check `frontend/test-results/llm-analysis/`.

See the [roadmap](../../Roadmap.md) for outstanding effectiveness measurements.
