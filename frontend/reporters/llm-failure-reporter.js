/**
 * Playwright reporter that captures test failures and sends them to Claude API for analysis.
 *
 * Registered in playwright.config.js alongside the standard reporter.
 */

const fs = require('fs');
const path = require('path');

class LLMFailureReporter {
  constructor(options = {}) {
    this.options = {
      outputDir: options.outputDir || 'test-results/llm-analysis',
      apiEndpoint: options.apiEndpoint || 'http://localhost:8000',
      enableAnalysis: options.enableAnalysis !== false,
      timeoutMs: options.timeoutMs || 8000,
      ...options,
    };

    // Ensure output directory exists
    this._ensureOutputDir();

    this.failures = [];
    this.pendingAnalyses = [];
  }

  onBegin(config, suite) {
    // Reset failures at start of test run
    this.failures = [];
    this.pendingAnalyses = [];
  }

  onTestEnd(test, result) {
    // Capture failures
    const unexpectedFailure = ['failed', 'timedOut'].includes(result.status) &&
      result.status !== test.expectedStatus;
    const unexpectedPass = result.status === 'passed' && test.expectedStatus === 'failed';
    if (unexpectedFailure || unexpectedPass) {
      const failure = this._extractFailureInfo(test, result);
      this.failures.push(failure);

      if (this.options.enableAnalysis) {
        this.pendingAnalyses.push(this._analyzeFailure(failure));
      }
    }
  }

  async onEnd(result) {
    await Promise.all(this.pendingAnalyses);
    this._ensureOutputDir();
    const reportPath = path.join(this.options.outputDir, 'llm-analysis-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        totalFailures: this.failures.length,
        failures: this.failures,
      },
      null,
      2
    ));

    console.log(`\nLLM failure report: ${reportPath} (${this.failures.length} failure(s))`);
  }

  /**
   * Extract failure information from test result
   */
  _extractFailureInfo(test, result) {
    const error = result.errors[0] || {};
    const location = test.location || {};
    const context = this._extractPageContext(result.attachments || []);

    return {
      timestamp: new Date().toISOString(),
      test_name: test.title || 'Unknown Test',
      file: location.file || 'unknown',
      line: location.line || 0,
      error_message: error.message || (result.status === 'passed'
        ? 'Test passed unexpectedly; it was expected to fail'
        : 'No error message'),
      stack_trace: error.stack || '',
      selector: this._extractSelector(error.message),
      page_url: context.page_url || (result.stdout ? this._extractUrl(result.stdout) : 'unknown'),
      page_title: context.page_title || 'unknown',
      dom_context: context.dom_context || {},
      status: result.status,
      duration: result.duration,
      llm_analysis: null, // Will be populated if analysis is enabled
    };
  }

  _extractPageContext(attachments) {
    const attachment = attachments.find((item) => item.name === 'failure-context');
    if (!attachment || !attachment.body) return {};
    try {
      return JSON.parse(attachment.body.toString());
    } catch (error) {
      console.warn('Could not parse failure page context:', error.message);
      return {};
    }
  }

  /**
   * Extract selector from error message
   */
  _extractSelector(errorMessage) {
    if (!errorMessage) return 'unknown';

    // Common Playwright error patterns:
    // "Locator expected a single element matching ...but found 2"
    // "locator.click: Timeout ... waiting for locator("...")"
    // "locator.fill: element not found inside "..."

    const patterns = [
      /locator\(\s*(['"`])([\s\S]*?)\1\s*\)/i,
      /matching (['"`])([\s\S]*?)\1/i,
      /inside (['"`])([\s\S]*?)\1/i,
    ];

    for (const pattern of patterns) {
      const match = errorMessage.match(pattern);
      if (match && match[2]) {
        return match[2];
      }
    }

    return 'unknown';
  }

  /**
   * Extract page URL from stdout (if available)
   */
  _extractUrl(stdout) {
    const output = stdout.map((chunk) => chunk.toString()).join('');
    const match = output.match(/(?:navigated to|goto).*?['"`](https?:\/\/[^'"`\s]+)['"`]/i);
    if (match && match[1]) {
      return match[1];
    }
    return 'unknown';
  }

  /**
   * Send failure to backend for LLM analysis
   */
  async _analyzeFailure(failure) {
    if (!this.options.enableAnalysis) return;

    try {
      const response = await fetch(
        `${this.options.apiEndpoint}/api/test/analyze-failure`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(failure),
          signal: AbortSignal.timeout(this.options.timeoutMs),
        }
      );

      if (response.ok) {
        const analysis = await response.json();
        failure.llm_analysis = analysis;
      } else {
        console.warn(`Analysis API returned ${response.status}`);
      }
    } catch (err) {
      console.warn('Could not reach analysis API:', err.message);
      // Non-fatal; continue without analysis
    }
  }

  /**
   * Ensure output directory exists
   */
  _ensureOutputDir() {
    if (!fs.existsSync(this.options.outputDir)) {
      fs.mkdirSync(this.options.outputDir, { recursive: true });
    }
  }
}

module.exports = LLMFailureReporter;
