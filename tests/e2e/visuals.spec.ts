import { test, expect, type Page } from '@playwright/test';
import { MAP_APPS, open, trackErrors, noHScroll } from './helpers';

interface Fig { id: string; animate?: { control: string }; controls: { id: string; type: string; min?: number; max?: number; default: unknown; options?: { value: string }[] }[] }
const figuresOf = async (page: Page, app: string): Promise<Fig[]> => { await open(page, app); return page.evaluate(() => (window as any).__study.content.figures); };

/** A cheap fingerprint of every canvas in the figure stage, and how many pixels are non-transparent. */
const stageInk = (page: Page) => page.evaluate(() => {
  const cvs = [...document.querySelectorAll('[data-testid=fig-stage] canvas, .viz-slot canvas')] as HTMLCanvasElement[];
  let ink = 0, sig = '';
  for (const c of cvs) {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] > 0) n++;
    ink += n; sig += `${c.width}x${c.height}:${c.toDataURL().length}:${c.toDataURL().slice(-120)}|`;
  }
  return { canvases: cvs.length, ink, sig };
});

async function nudge(page: Page, f: Fig) {
  const r = f.controls.find((c) => c.type === 'range' && (c.max ?? 0) > (c.min ?? 0));
  if (r) {
    const target = (r.min as number) + ((r.max as number) - (r.min as number)) * (Math.abs(((r.default as number) - (r.min as number)) / ((r.max as number) - (r.min as number)) - 0.7) < 0.1 ? 0.25 : 0.7);
    await page.locator(`[data-testid=controls] input[type=range][data-k="${r.id}"]`).first().fill(String(target));
    return r.id;
  }
  const s = f.controls.find((c) => c.type === 'select');
  if (s) { const other = s.options!.find((o) => o.value !== s.default)!.value; await page.locator(`[data-testid=controls] select[data-k="${s.id}"]`).selectOption(other); return s.id; }
  const tgl = f.controls.find((c) => c.type === 'toggle');
  if (tgl) { await page.locator(`[data-testid=controls] input[type=checkbox][data-k="${tgl.id}"]`).click(); return tgl.id; }
  throw new Error(`figure ${f.id} has nothing to nudge`);
}

for (const app of MAP_APPS) {
  test.describe(`${app}: every new figure renders and responds`, () => {
    test('each figure draws ink, reacts to a control, its presets apply, and it animates (play/pause)', async ({ page }) => {
      test.skip(app === 'physics', 'map-only first build: the example drawings are static (no controls or presets)');
      test.setTimeout(240_000);
      const errs = trackErrors(page);
      const figs = (await figuresOf(page, app)).filter((f) => f.id !== 'expm');
      expect(figs.length).toBeGreaterThanOrEqual(app === 'linear-systems' ? 18 : app === 'control-systems' ? 50 : (app as string) === 'sim-project' ? 9 : 0);
      for (const f of figs) {
        await page.goto(`/${app}/index.html#/figure/${f.id}`);
        await page.reload();
        await expect(page.getByTestId('fig-stage'), f.id).toBeVisible();
        await expect.poll(async () => (await stageInk(page)).ink, { message: `${f.id} draws something`, timeout: 6000 }).toBeGreaterThan(40);
        const before = await stageInk(page);
        expect(before.canvases, `${f.id} canvases`).toBeGreaterThanOrEqual(2);
        const k = await nudge(page, f);
        await expect.poll(async () => (await stageInk(page)).sig, { message: `${f.id} responds to ${k}`, timeout: 5000 }).not.toBe(before.sig);
        // presets
        const presets = page.locator('[data-testid=controls] .st-presets button');
        expect(await presets.count(), `${f.id} presets`).toBeGreaterThan(0);
        for (let i = 0; i < Math.min(await presets.count(), 4); i++) { await presets.nth(i).click(); expect((await stageInk(page)).ink, `${f.id} preset ${i}`).toBeGreaterThan(20); }
        // the look-for line is present
        await expect(page.getByTestId('look-for'), `${f.id} look-for`).toBeVisible();
        if (f.animate) {
          await page.getByTestId('reset').click();
          const btn = page.getByTestId('play');
          await expect(btn).toContainText('Play');
          const s0 = (await stageInk(page)).sig;
          await btn.click();
          await expect(btn).toHaveAttribute('aria-pressed', 'true');
          await expect.poll(async () => (await stageInk(page)).sig, { message: `${f.id} animates`, timeout: 5000 }).not.toBe(s0);
          await btn.click();
          await expect(btn).toHaveAttribute('aria-pressed', 'false');
          const s1 = (await stageInk(page)).sig; await page.waitForTimeout(250);
          expect((await stageInk(page)).sig, `${f.id} stops when paused`).toBe(s1);
        }
      }
      expect(errs).toEqual([]);
    });

    test('with prefers-reduced-motion there is no autoplay and a Step button advances the figure', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const figs = (await figuresOf(page, app)).filter((f) => f.animate);
      expect(figs.length).toBeGreaterThanOrEqual(app === 'linear-systems' ? 4 : app === 'control-systems' ? 1 : (app as string) === 'sim-project' ? 4 : 0);
      for (const f of figs.slice(0, 5)) {
        await page.goto(`/${app}/index.html#/figure/${f.id}`); await page.reload();
        const btn = page.getByTestId('play');
        await expect(btn).toContainText('Step');
        await expect.poll(async () => (await stageInk(page)).ink).toBeGreaterThan(40);
        const a = (await stageInk(page)).sig; await page.waitForTimeout(400);
        expect((await stageInk(page)).sig, `${f.id} idle`).toBe(a);
        await btn.click();
        await expect.poll(async () => (await stageInk(page)).sig, { message: `${f.id} steps` }).not.toBe(a);
      }
    });

    test('every dive with a figure shows it inline with ink, and fits a 390px phone', async ({ page }) => {
      test.setTimeout(180_000);
      await open(page, app);
      const dives: { id: string; html: string }[] = await page.evaluate(() => (window as any).__study.content.dives);
      const withFig = dives.filter((d) => d.html.includes('data-figure='));
      expect(withFig.length).toBe(dives.length); // every deep dive gets at least one visual
      for (const d of withFig) {
        for (const width of [1300, 390]) {
          await page.setViewportSize({ width, height: 900 });
          await page.goto(`/${app}/index.html#/dive/${d.id}`); await page.reload();
          await expect(page.locator('.viz-slot canvas').first(), `${d.id}@${width}`).toBeVisible();
          await expect.poll(async () => (await stageInk(page)).ink, { message: `${d.id}@${width} ink` }).toBeGreaterThan(30);
          if (width === 390) {
            expect(await noHScroll(page), `${d.id}: no horizontal scroll at 390px`).toBe(true);
            const box = await page.locator('.viz-slot').first().boundingBox();
            expect(box!.x + box!.width, `${d.id}: figure inside viewport`).toBeLessThanOrEqual(391);
          }
        }
      }
    });

    test('the running example appears on the map, in node popups and on dives', async ({ page }) => {
      await open(page, app);
      const c = await page.evaluate(() => (window as any).__study.content);
      expect(c.subject.runningExample.title.length).toBeGreaterThan(5);
      // the running examples are Example nodes on the map (Nov 20): the first one opens its introduction; no separate section
      await expect(page.getByTestId('running-example')).toHaveCount(0);
      const ex = c.subject.runningExample.refs[0];
      await page.locator(`[data-testid=map-ref][data-ref="${ex.id}"]`).dispatchEvent('click');
      await expect(page.getByTestId('ref-question')).toBeVisible(); await expect(page.getByTestId('ref-about')).toBeVisible();
      await page.keyboard.press('Escape');
      const node = c.maps.flatMap((m: any) => m.nodes.map((n: any) => ({ ...n, map: m }))).find((n: any) => n.id !== 'root' && n.addsToExample);
      const mi = c.maps.indexOf(node.map);
      if (mi > 0) await page.locator('[data-testid=concept-map] [role=tab]').nth(mi).click();
      await page.locator(`[data-testid=map-node][data-node="${node.id}"]`).dispatchEvent('click');
      await expect(page.getByTestId('adds-to-example')).toBeVisible();
      // the fixed pop-up template (node.pop, opt-in per app) shows rough words + next question instead of the accounts-for callout
      if (node.pop) { await expect(page.getByTestId('pop-rough')).toBeVisible(); await expect(page.getByTestId('pop-next')).toBeVisible(); }
      else await expect(page.getByTestId('accounts-for')).toBeVisible();
      const dive = c.dives[0];
      if (!dive) return; // apps ported verbatim (legacy board) have no dives yet
      await page.goto(`/${app}/index.html#/dive/${dive.id}`); await page.reload();
      await expect(page.getByTestId('dive-example')).toContainText(/adds/i);
    });
  });
}

test('linear-systems: map figures are captioned and panels labelled (box 3 and box 2)', async ({ page }) => {
  await open(page, 'linear-systems');
  await page.locator('[data-testid=map-node][data-node="LIN"]').dispatchEvent('click');
  const cap = page.getByTestId('pop-figcap');
  await expect(cap).toBeVisible(); await expect(cap).toContainText('(a)'); await expect(cap).toContainText('(b)'); await expect(cap).toContainText('homogeneity');
  await expect(page.locator('.pop-figs .qfig-cap').first()).toHaveText('(a) 0.2 V');
  await expect(page.locator('.pop-figs .qfig-cap').nth(1)).toHaveText('(b) 2 V vs 4 V');
  await page.locator('[data-testid=map-node][data-node="SUP"]').dispatchEvent('click');
  await expect(page.getByTestId('pop-figcap')).toContainText('superposition plus a time shift');
});
