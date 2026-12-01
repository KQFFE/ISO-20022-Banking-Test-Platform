const { test: base, expect } = require('@playwright/test');

const test = base.extend({
  failureContext: [async ({ page }, use, testInfo) => {
    await use();
    if (testInfo.status === testInfo.expectedStatus || page.isClosed()) return;

    try {
      const context = await page.evaluate(() => {
        const tags = ['main', 'form', 'input', 'select', 'textarea', 'button', 'a', 'table'];
        return {
          page_url: window.location.href,
          page_title: document.title,
          dom_context: Object.fromEntries(tags.map((tag) => [
            tag, document.getElementsByTagName(tag).length,
          ])),
        };
      });
      await testInfo.attach('failure-context', {
        body: Buffer.from(JSON.stringify(context)),
        contentType: 'application/json',
      });
    } catch (error) {
      console.warn('Could not capture failure page context:', error.message);
    }
  }, { auto: true }],
});

module.exports = { test, expect };
