// UI checks for the POS screen (needs a running dev server and Playwright).
// Usage: node scripts/verify-pos-ui.cjs <url> <outDir>
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const [url, outDir] = process.argv.slice(2);
if (!url || !outDir) {
  console.error('Usage: node scripts/verify-pos-ui.cjs <url> <outDir>');
  process.exit(2);
}

const VIEWPORTS = {
  desktop: { width: 1366, height: 768 },
  mobile: { width: 390, height: 844 },
};

const seed = fs.readFileSync(path.join(__dirname, '../src/data/initialData.ts'), 'utf8');
const [, username, password] = seed.match(/username: '(admin)', password: '([^']+)'/);

let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && detail ? ` -- ${detail}` : ''}`);
};

/** Logs in on a fresh browser context; `shopName` overrides the stored setting. */
async function openPos(browser, { viewport, dark = false, shopName }) {
  const context = await browser.newContext({ viewport });
  await context.route(
    (u) => u.host === 'localhost:54321' || u.host === 'images.unsplash.com',
    (route) => route.abort()
  );
  await context.addInitScript((d) => localStorage.setItem('pos_app_dark_mode', String(d)), dark);
  const page = await context.newPage();
  await page.goto(url);
  const userField = page.locator('input[type="text"]');
  await userField.waitFor();
  if (shopName !== undefined) {
    await page.evaluate((name) => {
      const key = 'THAI_MULTI_POS_2026_settings';
      const settings = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({ ...settings, shopName: name }));
    }, shopName);
    await page.reload();
  }
  await userField.fill(username);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click();
  await page.locator('header').waitFor();
  return { context, page };
}

const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });

async function checkLayout(page, label) {
  const result = await page.evaluate(() => {
    const header = document.querySelector('header');
    const box = header.getBoundingClientRect();
    const outside = [...header.querySelectorAll('button')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ el, r }) => r.width && r.height && getComputedStyle(el).visibility !== 'hidden')
      .filter(
        ({ r }) =>
          r.left < Math.max(box.left, 0) - 0.5 ||
          r.right > Math.min(box.right, innerWidth) + 0.5 ||
          r.top < Math.max(box.top, 0) - 0.5 ||
          r.bottom > Math.min(box.bottom, innerHeight) + 0.5
      )
      .map(({ el }) => (el.getAttribute('aria-label') || el.title || el.textContent).trim().slice(0, 30));
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
      height: box.height,
      outside,
    };
  });
  check(
    `${label}: no horizontal page scroll`,
    result.scrollWidth <= result.innerWidth,
    `scrollWidth ${result.scrollWidth} > ${result.innerWidth}`
  );
  check(`${label}: header height <= 72px`, result.height <= 72, `height ${result.height}`);
  check(
    `${label}: header buttons inside header and screen`,
    result.outside.length === 0,
    `outside: ${result.outside.join(' | ')}`
  );
}

async function checkUserMenu(page, label) {
  await page.getByRole('button', { name: /เมนู/ }).first().click();
  const menu = page.getByTestId('user-menu');
  const box = (await menu.count()) ? await menu.boundingBox() : null;
  const { width, height } = page.viewportSize();
  check(
    `${label}: user menu fits the screen`,
    !!box && box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height,
    box ? JSON.stringify(box) : 'menu not found'
  );
  const sound = menu.getByRole('switch');
  check(`${label}: sound switch is in the user menu`, (await sound.count()) === 1);
  const before = await sound.getAttribute('aria-checked');
  await sound.click();
  const after = await sound.getAttribute('aria-checked');
  check(`${label}: sound switch toggles`, !!before && !!after && before !== after, `${before} -> ${after}`);
  await sound.click(); // restore
  await page.waitForTimeout(300); // let the chevron and fade-in settle
  await shot(page, `${label}-menu`);
  await page.mouse.click(5, height - 5); // click outside closes the menu
}

async function checkInfoModal(page, label) {
  await page.locator('header').getByRole('button', { name: /ข้อมูล/ }).click();
  const text = await page.locator('header').innerText();
  for (const expected of ['ใบอนุญาตสมุนไพร:', 'อย. กระท่อม:', 'B.E. 2569 Compliant']) {
    check(`${label}: info window shows "${expected}"`, text.includes(expected));
  }
  await shot(page, `${label}-info`);
  await page.getByRole('button', { name: 'รับทราบและเข้าใจ' }).click();
}

async function checkShopName(page, label, expected) {
  const title = page.locator('header h1');
  const text = (await title.textContent()).trim();
  check(`${label}: shows the shop name`, text === expected.trim(), `got "${text}"`);
  const { height } = await title.boundingBox();
  check(`${label}: shop name is one line`, height <= 44, `height ${height}`);
}

async function checkNameGoesHome(page, label) {
  await page.getByRole('button', { name: /^เมนูผู้ใช้/ }).click();
  await page.getByTestId('user-menu').getByRole('button', { name: /คลังสินค้า \(Stock\)/ }).click();
  await page.locator('header h1').click();
  const current = await page.getByRole('button', { name: /^เมนูผู้ใช้/ }).innerText();
  const home = await page.getByPlaceholder(/ค้นหาชื่อสินค้า/).count();
  check(`${label}: clicking the shop name goes to POS`, home === 1, current);
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const [size, viewport] of Object.entries(VIEWPORTS)) {
      for (const dark of [false, true]) {
        const label = `${size}-${dark ? 'dark' : 'light'}`;
        const { context, page } = await openPos(browser, { viewport, dark });
        await shot(page, label);
        await checkLayout(page, label);
        await checkUserMenu(page, label);
        await checkInfoModal(page, label);
        await checkNameGoesHome(page, label);
        await context.close();
      }

      const names = {
        'long-name': 'ร้านสมุนไพรและเครื่องดื่มเพื่อสุขภาพครบวงจร สาขาสุขุมวิท '.repeat(3),
        'empty-name': '',
      };
      for (const [kind, shopName] of Object.entries(names)) {
        const label = `${size}-${kind}`;
        const { context, page } = await openPos(browser, { viewport, shopName });
        await shot(page, label);
        await checkLayout(page, label);
        await checkShopName(page, label, shopName || 'THAI MULTI BUSINESS POS');
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
