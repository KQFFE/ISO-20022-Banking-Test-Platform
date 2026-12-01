const { test, expect } = require('./test-fixtures');
const AxeBuilder = require('@axe-core/playwright').default;

test.describe('Accessibility', () => {
  const routes = ['/', '/payments', '/transactions', '/flows'];

  for (const route of routes) {
    test(`${route} page should have no axe violations`, async ({ page }) => {
      await page.goto(route);

      const accessibilityScanResults = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      expect(accessibilityScanResults.violations).toEqual([]);
    });
  }
});
