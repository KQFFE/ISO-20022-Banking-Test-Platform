# ISO 20022 Banking Test Platform

This application serves as a comprehensive test platform for interacting with and managing financial messages based on the ISO 20022 standard. It provides tools for viewing, validating, processing, and generating various financial message types, primarily focusing on payments and statements. The core scope includes simulating real-world financial message workflows, enabling developers and financial professionals to test integrations, validate message structures, and understand the lifecycle of ISO 20022 transactions in a controlled environment.

> **🚀 AI-Native Test Automation Initiative** — See [Roadmap.md](./Roadmap.md) for LLM-powered failure analysis and planned Applitools Eyes visual regression testing.

## Project Structure

The project is organized into two main components:
- **Backend**: A FastAPI application handling API requests, business logic, database interactions, and ISO 20022 message processing.
- **Frontend**: A React application providing a user interface for interacting with the backend, uploading files, viewing transactions, and managing flow definitions.

## Key Features
- **ISO 20022 Parsing**: Support for `pain.001` (Customer Credit Transfer Initiation) and `camt.054` (Bank-to-Customer Debit/Credit Notification).
- **Batch Processing**: Automatically groups multiple payment instructions within a single file under a unique Message ID (the MsgId field).
- **Smart Summaries**: Calculates total batch amounts and transaction counts during upload for easy reconciliation.
- **Validation**: Flow-configured BIC allowlists, IBAN exact/prefix patterns, optional IBAN checksum checks, and date window validation (30-day back/future checks).
- **Output Generation**: Generates multi-entry CAMT.054 XML files based on processed batch data.

In Flow Definitions, enable **Validate IBAN checksum** to check each uploaded
transaction's IBAN using basic structure checks and mod-97. It is off by default,
including for existing flows. The configured IBAN patterns still apply separately.
Checksum validation does not check country-specific IBAN lengths, account existence,
or ownership. BICs are compared with the configured allowlist, not a registration
database; an empty BIC or IBAN rule list imposes no allowlist or pattern restriction.

## Accessibility
The project uses WCAG 2.1 AA as a design goal, not a claim of conformance:
- **Perceivable**: Text alternatives for non-text content and high color contrast (min 4.5:1).
- **Operable**: Full keyboard navigability and clear focus indicators.
- **Understandable**: Consistent navigation and input assistance (labels/error messages).
- **Robust**: Use of semantic HTML and ARIA landmarks where necessary.

### Automated Accessibility Testing
The frontend CI pipeline includes an automated accessibility gate using `@axe-core/playwright`.

This runs against key pages using axe's WCAG 2.0 and 2.1 A/AA rule tags
(`wcag2a`, `wcag2aa`, `wcag21a`, and `wcag21aa`), including checks for:
- unlabeled form controls
- missing form field names
- invalid ARIA usage
- poor color-contrast and semantic navigation issues (as flagged by axe)

The accessibility suite is in `frontend/e2e/accessibility.spec.js` and runs in
GitHub Actions before the rest of the frontend suite. If axe reports violations,
the `test` job fails. Blocking a merge requires branch protection or a ruleset
that requires this status check.

This is a CI validation layer, not a substitute for manual accessibility testing or an assessment of WCAG conformance.

## Project Architecture

### Backend (`/backend`)
- **API Layer**: `app/api/` handles HTTP routing (FastAPI).
- **Service Layer**: `app/services/transaction_service.py` contains the core business logic.
- **Logic Layer**: `app/parsers/` contains ISO 20022 specific parsing and validation.
- **Data Layer**: `app/db/` manages SQLAlchemy models and migrations (Alembic).

### Frontend (`/frontend`)
- **Views**: `src/pages/`
    - **Overview**: High-level system stats.
    - **Payments**: Testing and execution of payment flows.
    - **Transactions**: Audit history of all processed messages.
    - **Mandates and DD**: Specific testing for mandate management.
    - **Batches**: Grouped view of message IDs and batch totals.
    - **Flow Definitions**: Management of BIC/IBAN validation rules.
    - **Test Files**: Scoped generation of ISO 20022 XML files.
    - **Market Rules**: Documentation of field-level requirements.
- **Stability**: `e2e/` contains Playwright end-to-end tests targeting `data-testid` attributes.

## Getting Started

### 1. Prerequisites
- Python 3.9+
- Node.js 18+ & npm

### 2. Setup
With Python and Node.js installed, open a terminal at the project root.

**Windows PowerShell:**
```powershell
npm install; if ($? -and $LASTEXITCODE -eq 0) { .\backend\venv\Scripts\Activate.ps1 }
```

**Windows Command Prompt:**
```cmd
npm install && call backend\venv\Scripts\activate.bat
```

**macOS/Linux:**
```bash
npm install && source backend/venv/bin/activate
```

This creates `backend/venv` if needed, installs Python and frontend dependencies
and Playwright browsers, and applies Alembic migrations. Internet access is
needed for missing packages and browsers. After installation succeeds, the command
activates the venv in this terminal. Keep it open for development and testing;
for example, run `cd backend` and `python -m pytest`.

The activation is performed by your shell after `npm install` finishes; npm
cannot activate its parent terminal by itself.

**Database:** Every root `npm install` applies migrations to the configured
database. Check `DATABASE_URL` in the environment or `backend/.env` and back up
the database first. Without configuration, the backend uses SQLite. Root
`npm ci` also runs setup unless scripts are disabled.

### 3. Running the App
Open **another terminal** at the project root and run:

```bash
npm start
```

Both servers run in this second terminal with labeled output. Press Ctrl+C to
stop them. You do not need to activate the venv there: the backend uses its venv
Python directly. Run `npm run backend` or `npm run frontend` separately if preferred.

> **Backend Configuration:** The backend defaults to SQLite (`test.db`) and loads `backend/.env` if present. The application starts without an API key, but Claude failure analysis requires one.

## AI-Native Test Automation (Phase 1)

The Playwright reporter captures unexpected failures and timeouts and requests Claude
diagnosis through the backend. It suggests fixes for a developer to review; it does not
automatically modify tests. Selector extraction is best-effort. The failure fixture
captures the page URL and title and counts selected HTML tags; it does not capture raw
HTML. New E2E specs should import `test` and `expect` from `./test-fixtures` to include
that page context. Tests using Playwright's standard fixture still produce a failure
record, but without that context.

**Data and cost:** When analysis is enabled and a key is configured, test names,
failure messages, stack traces, selectors, URLs, titles, and DOM tag counts are sent to Anthropic.
Use synthetic test data only, review what tests may expose, and disable analysis when
that data must not leave the machine. Real API calls may incur charges.

### Setup Phase 1 Features

1. **Create `backend/.env` if it does not already exist.** From the repository
   root in PowerShell:
   ```powershell
   if (-not (Test-Path .\backend\.env)) { Copy-Item .\.env.example .\backend\.env }
   ```
   On macOS/Linux:
   ```bash
   cp -n .env.example backend/.env
   ```
   Do not overwrite an existing `backend/.env` containing your configuration.

2. **Edit `backend/.env` with your Claude API key and model:**
   ```
   DATABASE_URL="sqlite:///./test.db"
   ANTHROPIC_API_KEY="sk-ant-your-key-here"
   CLAUDE_MODEL="claude-sonnet-5-5"
   ```
   
   > **Model options (Dec 2026):**
   > - `claude-opus-5-5` ← Higher-capability option
   > - `claude-sonnet-5-5` ← Example setting, good balance of speed/intelligence
   > - `claude-haiku-5-5` ← Budget option, fastest

3. **Verify API Connection:**
   In the development terminal from setup, with the backend venv active, go to
   `backend` if you are still at the project root and send a small API request.
   This makes a real request and may incur charges:
   ```bash
   cd backend
   python -c "import os; from dotenv import load_dotenv; from anthropic import Anthropic; load_dotenv('.env'); response = Anthropic().messages.create(model=os.environ['CLAUDE_MODEL'], max_tokens=50, messages=[{'role': 'user', 'content': 'Reply briefly: connection successful.'}]); print('API request succeeded; model:', response.model)"
   ```
   
   A successful request prints the model returned by the API. Existing environment
   variables take precedence over values in `.env`, as they do for the backend.

4. **Troubleshooting API Connection:**
   - **"ModuleNotFoundError: No module named 'anthropic'"** → Run `pip install -r requirements.txt` again
   - **"401 Unauthorized"** → Check your API key at https://console.anthropic.com/account/keys and use straight quotes (`"`) rather than curly quotes in `.env`
   - **"Model not found"** → Verify you're using a valid Claude 5.5 model ID (see options above)

**Backend automatically includes** test failure analysis endpoint:
   - `POST /api/test/analyze-failure` — receives failure details, returns Claude analysis
   - `GET /api/test/health` — health check

### Running POC Test

Configure `backend/.env` as above and start both servers with `npm start` in the
second terminal, as described in [Running the App](#3-running-the-app). Keep
that terminal open. In a separate development terminal, start at the project root
and run the intentional failure (PowerShell):

```powershell
cd frontend
$env:RUN_LLM_POC = "1"
npx playwright test poc-llm-analysis.spec.js
Remove-Item Env:\RUN_LLM_POC
```

On macOS/Linux, run from the project root:

```bash
cd frontend
RUN_LLM_POC=1 npx playwright test poc-llm-analysis.spec.js
```

The test intentionally exits with failure; normal suite runs skip it. The reporter
writes `frontend/test-results/llm-analysis/llm-analysis-report.json`, including any
analysis received under `failures[].llm_analysis`. Set `LLM_ANALYSIS_OUTPUT_DIR`
before running Playwright to change the report directory. Do not override the
configured reporter with `--reporter`, or the LLM reporter will not run.
Requests run concurrently and are limited to eight seconds each;
the reporter waits for them before writing the report. An unavailable backend or API
produces a warning and leaves the analysis `null` without hiding the test failure.

To run focused regression tests without calling Claude, use separate development
terminal commands:

```bash
# From frontend
node --test reporters/llm-failure-reporter.test.js

# From backend, with the venv active
python -m pytest tests/test_test_analysis.py
```

**Troubleshooting the report:**
- **503:** Set `ANTHROPIC_API_KEY` in `backend/.env` or the backend environment,
  then restart the backend.
- **Connection warning or `null` analysis:** Check that the backend is running on
  port 8000, the provider is reachable, and the request finishes within eight seconds.
- **Mock analysis:** Check `CLAUDE_MODEL` and account access; a model-not-found
  response is marked `[MOCK RESPONSE]`.
- **No JSON report:** Check the report directory and ensure the configured reporter
  was not overridden.

### Testing LLM Analysis Endpoint (Manual)

To verify Claude integration is working (see below for mock vs. real responses):

**Note on API Access:** A model-not-found (404) response uses a clearly marked mock
analysis. Other provider errors are reported as errors; missing credentials return
HTTP 503. Backend INFO logs record analysis requests and successful token usage;
consult the provider dashboard for authoritative billing and usage.

With `npm start` running, test the endpoint from a separate terminal:

```powershell
# From any terminal (not the one running uvicorn)
$failureData = @{
    test_name = "accessibility test with intentional failure"
    file = "e2e/poc-llm-analysis.spec.js"
    line = 22
    error_message = "element(s) not found"
    stack_trace = "..."
    selector = "[data-testid='nonexistent-button-that-moved']"
    page_url = "http://localhost:3000"
    page_title = "ISO 20022 Banking Test Platform"
    status = "failed"
    duration = 6500
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:8000/api/test/analyze-failure" `
  -Method POST `
  -ContentType "application/json" `
  -Body $failureData `
  -UseBasicParsing | Select-Object -ExpandProperty Content | ConvertFrom-Json | ConvertTo-Json
```

**Expected:** JSON response with `success: true` and Claude's analysis (root_cause, suggestions, confidence).

### Disable Phase 1 (Optional)

With both servers running, use a development terminal at the project root to
retain the JSON failure report but avoid requests to the analysis endpoint:
```powershell
cd frontend
$env:DISABLE_LLM_ANALYSIS = "true"
npx playwright test
Remove-Item Env:\DISABLE_LLM_ANALYSIS
```

**Documentation:**
- See [Roadmap.md](./Roadmap.md) for AI-Native Test Automation initiative

### GitHub Actions / CI on Commit
Pushes to `main` and pull requests targeting `main` trigger the workflow in
`.github/workflows/ci.yml`.

The CI job does the following:

1. installs root Node dependencies with `npm ci --ignore-scripts`
2. creates the backend venv, installs Python requirements, and applies migrations
3. installs frontend dependencies and starts the backend
4. runs backend tests and checks the backend is responding
5. installs Playwright Chromium (retrying transient failures up to three attempts)
   and runs the reporter regression tests
6. runs accessibility and frontend E2E tests (the intentional POC is skipped)

CI disables the root setup lifecycle and performs those setup steps explicitly.

CI does not configure Anthropic credentials. The reporter records accessibility
and other frontend test failures, but analysis is unavailable without a key.
Failed analysis requests can produce warnings. The JSON report stays on the
runner and is not uploaded as an artifact.

If any of these steps fail, the GitHub Actions `test` job fails.

This is how GitHub prevents a broken commit from being merged when branch protection or a ruleset requires the status check to pass.

#### CI structure in practice
This repository is a validation-focused project, not a remote deployment project. The workflow is designed to protect the branch by checking that:
- the backend still works
- database migrations still succeed
- the API responds correctly
- frontend behavior still passes Playwright assertions
- accessibility regressions are caught automatically

## Testing & Quality

### Automated Testing
We use `pytest` for the backend and `Playwright` for frontend E2E.
Run `node --test scripts/setup.test.js` to check the npm setup workflow without
installing packages or changing a database.

### Synthetic ISO 20022 Test Data

The backend includes a deterministic generator for test-only German `pain.001.001.03` files. It uses no external services or customer data and creates synthetic payer/merchant labels, EUR amounts, today's execution date, and checksum-valid German IBANs. Synthetic BICs are paired with the bank-code portion of the generated debtor IBAN.

Generate a file from the `backend` directory with the venv active:

```bash
python -m app.services.synthetic_data --count 25 --seed 42 --output outputs/synthetic-pain001.xml
```

The count must be between 1 and 500. Reusing the seed on the same day reproduces the payment data. The Python generator also accepts an explicit execution date from today through 30 days ahead; the command above uses today. The generator validates IBAN checksums and routing-pair consistency, not account ownership, registered BIC status, every ISO 20022 business rule, or full XSD conformance. The resulting file is for local testing only and must not be sent to a bank or payment network.

Run its focused tests from the `backend` directory with `pytest tests/test_synthetic_data.py`.

#### Backend Tests (Pytest)
- **Logic Tests**: `backend/tests/test_iso_logic.py`
- **API Integration**: `backend/tests/test_api.py`

**Run Tests & View Coverage:** From the project root in the development
terminal where the backend venv is active:
```bash
# Run all backend tests
npm run test:backend

# Generate HTML coverage report
npm run test:backend:cov
# Open backend/htmlcov/index.html to view results
```

#### Frontend Tests (Playwright E2E)
Focuses on the "Golden Path", accessibility, and error handling.

The suite includes:
- end-to-end user journeys for flows, payments, and transactions
- validation checks for duplicate uploads and error states
- browser-level assertions for UI correctness
- automated WCAG accessibility checks using `@axe-core/playwright`

After completing setup and starting both servers with `npm start` in the second
terminal, run from the project root in a development terminal:

```bash
npm run test:frontend
```

Root `npm install` already installs the frontend dependencies and Playwright
browsers needed for these tests.

The accessibility spec is intentionally separate so the repo can distinguish between functional regression failures and accessibility violations. This makes it easier to debug and fix both categories independently while still blocking broken code in CI.

### Visual regression benchmark and optional AI diagnostics

The separate Playwright visual suite renders the **real Overview page** at a fixed desktop viewport with fixed, synthetic statistics. It intercepts the statistics API and blocks other external requests; it does not use a backend database. For offline styling, the Tailwind utilities used by the React source are compiled locally instead of loading the application's Tailwind CDN script. This is an approximation of the CDN's default styling, so CDN changes and external assets are not tested. No production or customer data should be used.

The test compares the page with a platform-specific screenshot, then injects four controlled changes: a missing action, an incorrect label, a shifted card, and an incorrect value. An unchanged control measures false positives. `results.json` reports changed pixels and true/false positives and negatives using a 0.00005 changed-pixel ratio cutoff. These five cases are a small calibration exercise, not evidence of real-world detection accuracy. The test fails if the baseline differs beyond the threshold, a seeded change is missed, or the unchanged control is detected. Screenshot comparison and this benchmark do not replace functional or axe accessibility tests.

From `frontend`, with dependencies and Playwright Chromium installed:

```bash
npm run test:visual:tools
npm run test:visual
```

The included Windows screenshot in `frontend/visual/benchmark.spec.js-snapshots/` is a **candidate, not an approved baseline**. Review it against the intended UI and synthetic fixture before accepting it in version control. Other operating systems require their own baseline; screenshots also depend on browser version, fonts, and rendering environment. When a baseline is absent, or an intentional UI change needs a new candidate, generate it explicitly:

```bash
npx playwright test --config visual/playwright.config.js --update-snapshots
```

This command overwrites that platform's baseline; inspect the resulting image and diff before accepting it. Never approve a baseline merely because a test or model suggests it. Keep reviewed baseline files under version control. Run without `--update-snapshots` for actual comparisons. The visual suite is intentionally outside ordinary CI and the existing accessibility suite; it is not a CI gate until a reproducible runner and its reviewed baseline are established.

After a run, `frontend/test-results/visual-benchmark/` contains the reference, the current UI, benchmark images, diffs, and `results.json`. A baseline mismatch still writes `actual-ui.png` and its manifest before failing, so it can be inspected. These files are local, ignored artifacts and can be overwritten by later runs.

#### Optional OpenAI diagnostic

No live model is called by the visual suite or ordinary CI. To use the optional diagnostic later, create an OpenAI API account and supply an API key with billing or available credits; a ChatGPT subscription does not necessarily include API usage. Image uploads may incur costs and are subject to the provider's data policies. Review **both** `baseline.png` and the selected case image in the latest output directory for synthetic, sanitized content before every upload. The checksums only detect changes after capture; they do not prove that content is safe. Do not use the command with real payment or customer data.

Set `OPENAI_API_KEY` in your environment without committing it, then explicitly confirm review (PowerShell example, from `frontend`):

```powershell
$env:OPENAI_API_KEY = ([System.Net.NetworkCredential]::new('', (Read-Host "OpenAI API key" -AsSecureString))).Password
node visual/diagnose.js actual-ui --confirm-reviewed-synthetic
# Or analyze a seeded case, e.g.:
node visual/diagnose.js missing-action --confirm-reviewed-synthetic
Remove-Item Env:OPENAI_API_KEY
```

The command defaults to `gpt-4o`; optionally set `OPENAI_VISION_MODEL` to an available vision-capable model. It sends only the selected reference and current image, not the benchmark ground truth, to OpenAI. It writes a local `<case>-diagnostic.json`. API, authentication, rate-limit, and malformed-response errors are reported rather than treated as success. The result is advisory only: it never changes selectors, approves baselines, or changes the Playwright result. Models can miss differences, hallucinate, and vary across runs.

For diagnostic usefulness, independently review each model output against the known seeded change (and the unchanged control). Copy `frontend/visual/ratings.example.json` to a local, untracked location and add one entry per case: `detected` records whether the model reported any visual change; `correct` means it identifies the actual change or correctly says none; `actionable` means it gives a useful location and description; `falseClaim` flags any invented difference; `notes` records the rationale. Then run `node visual/score.js <ratings.json>` from `frontend`. It compares `detected` with the controlled ground truth and reports true/false positives and negatives alongside the usefulness counts. Score only the controlled cases, not `actual-ui`, whose ground truth is unknown. The example is illustrative, not a measured result. Repeat runs and broaden cases before drawing conclusions.

### Troubleshooting
- **Database Migrations**: If `python -m alembic upgrade head` fails with a naming convention error, ensure the migration script explicitly names constraints for SQLite batch mode.
- **Frontend won't start / `react-scripts` not recognized**: run `npm install --prefix frontend` in a normal terminal. This error means the frontend dependencies have not been installed yet; the backend venv state does not affect the frontend.
- **Python Imports (Yellow/Red Squiggles)**: 
    1. In VS Code, run `Python: Select Interpreter` and point to `backend/venv/Scripts/python.exe`.
    2. If issues persist, ensure the `backend` directory is added to your IDE's "Source Roots" or `python.analysis.extraPaths`.