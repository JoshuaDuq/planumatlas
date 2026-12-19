// BUILD-10: axe on the composed, loaded app in each theme, then with a selection, each at a desktop
// and a 390 px phone width. Each pair loads the app afresh under its own timeout. Each feature's own
// states (open dialogs, French, every panel) are axe-checked in its browser test.
import { expect, test } from '../fixtures.ts';

for (const [colorScheme, selected] of [
  ['light', false],
  ['dark', false],
  ['dark', true],
] as const) {
  const view = selected ? 'with a selection' : 'without a selection';
  test(`the loaded app passes axe in ${colorScheme} mode ${view} at desktop and phone widths`, async ({
    app,
  }) => {
    test.setTimeout(240_000);
    const { page } = app;
    await test.step('Load the anatomy and wait for the theme', async () => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width: 1280, height: 800 });
      await app.gotoHash();
      await app.ready();
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
    });
    if (selected) {
      await test.step('Select the left middle temporal gyrus', async () => {
        await page.evaluate(() => (location.hash = 'region=destrieux:left:38'));
        await expect(page.getByRole('button', { name: 'Clear selection' })).toBeVisible({
          timeout: 30_000,
        });
      });
    }
    await test.step('Check desktop accessibility', async () => {
      expect(await app.axe()).toEqual([]);
    });
    await test.step('Check phone accessibility', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
      if (selected) {
        await expect(
          page.getByRole('button', { name: 'Middle temporal gyrus L, left' }),
        ).toBeVisible({ timeout: 30_000 });
      }
      expect(await app.axe()).toEqual([]);
    });
  });
}
