import { test, expect } from '@playwright/test';
import { open } from './helpers';

// PHYS-4 (Malcolm): physics opts in to comesBackSeenOnly. An Example node's "Where this example comes back" list shows only
// boxes the reader has already opened, and a neutral line until then. Linear Systems does not opt in and is unchanged.
test.describe('physics: comes-back lists show only boxes already opened', () => {
  test('ball: neutral line first, then only the opened box, with its own why', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await open(page, 'physics');
    await page.evaluate(() => localStorage.removeItem('study-tools:physics:progress'));
    await page.reload(); await page.waitForFunction(() => !!(window as any).__study);
    const ball = page.locator('[data-testid=map-ref][data-ref="ball"]');
    await ball.dispatchEvent('click');
    await expect(page.getByTestId('ref-comesback-none')).toHaveText('Boxes you have already opened that use this example will be listed here.');
    await expect(page.getByTestId('ref-comesback')).toHaveCount(0);
    // open Heat and thermodynamics, then reopen the ball
    await page.locator('[data-testid=map-node][data-node="THERM"]').dispatchEvent('click'); await page.waitForTimeout(400);
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await ball.dispatchEvent('click');
    const links = page.getByTestId('ref-comesback-link');
    await expect(links).toHaveCount(1);
    await expect(links.first()).toHaveAttribute('data-node', 'THERM');
    await expect(page.getByTestId('ref-comesback-why').first()).toContainText('Where does the energy go when a catch removes it?');
    await expect(page.getByTestId('ref-comesback-none')).toHaveCount(0);
  });
  test('linear-systems still lists its comes-back boxes before they are opened', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await open(page, 'linear-systems');
    await page.evaluate(() => localStorage.removeItem('study-tools:linear-systems:progress'));
    await page.reload(); await page.waitForFunction(() => !!(window as any).__study);
    await page.locator('[data-testid=map-ref]').first().dispatchEvent('click');
    expect(await page.getByTestId('ref-comesback-link').count()).toBeGreaterThan(0);
    await expect(page.getByTestId('ref-comesback-none')).toHaveCount(0);
  });
});
