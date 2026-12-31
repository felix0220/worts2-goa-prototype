const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = process.env.DEMO_URL;
const out = path.join(process.env.TEST_OUT, 'requester-guide');
fs.mkdirSync(out, { recursive: true });

async function checkGuide(browser, width) {
  const context = await browser.newContext({
    viewport: { width, height: width < 600 ? 844 : 650 },
    reducedMotion: 'reduce',
  });
  try {
    const page = await context.newPage();
    const button = name => page.getByRole('button', { name, exact: true });
    const guide = page.locator('#f17-guide');
    const screenshot = label => page.screenshot({ path: path.join(out, width + '-' + label + '.png') });
    await page.goto(origin);
    await button('Continue as Kevin').click();
    await guide.waitFor();
    assert.equal(await button('Open PRISM Requests').count(),0);
    assert.equal(await page.locator('.dashboard-greeting').isVisible(),true);

    for (const [i, title] of ['Start a work order', 'Continue a draft', 'Find a work order', 'Check progress', 'See what needs your response'].entries()) {
      await guide.getByRole('heading', { name: title, exact: true }).waitFor();
      assert.equal(await guide.locator('#f17-step').innerText(), 'Step ' + (i + 1) + ' of 5');
      assert.ok((await guide.locator('#f17-body').innerText()).trim());
      const bounds = await guide.boundingBox();
      assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1, 'popover fits the viewport');
      if (i === 0) {
        await screenshot('first-visit');
        // Scroll the product's real overflow ancestor, including a slotted workspace.
        const scrolled = await page.evaluate(() => {
          const target = document.querySelector('[data-f17-target]');
          const root = FloatingUIDOM.getOverflowAncestors(target).find(el =>
            el instanceof HTMLElement && el.scrollHeight > el.clientHeight + 120
          ) || document.scrollingElement;
          if (root.scrollHeight <= root.clientHeight + 120) return false;
          root.scrollTop = root.scrollHeight;
          window.restoreGuideScroll = () => { root.scrollTop = 0 };
          return true;
        });
        assert.ok(scrolled, 'dashboard offers a scrollable viewport');
        await guide.waitFor({ state: 'hidden' });
        await page.evaluate(() => window.restoreGuideScroll());
        await guide.waitFor();
      }
      if (i === 2) {
        await screenshot('search');
        await button('Back').click();
        await guide.getByRole('heading', { name: 'Continue a draft' }).waitFor();
        await button('Next').click();
        await guide.getByRole('heading', { name: title }).waitFor();
      }
      await button(i === 4 ? 'Done' : 'Next').click();
    }
    await guide.waitFor({ state: 'hidden' });
    await page.reload();
    await page.locator('.dashboard-greeting').waitFor();
    assert.equal(await guide.isVisible(), false);
    await screenshot('return-visit');
    await page.evaluate(() => { location.hash = '/help' });
    await button('Replay five-step guide').click();
    await guide.waitFor();
    await page.keyboard.press('Escape');
    await guide.waitFor({ state: 'hidden' });
    console.log('PASS first visit, five anchors, scroll clipping, repeat entry and replay at', width);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [1440, 390]) await checkGuide(browser, width);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1 });
