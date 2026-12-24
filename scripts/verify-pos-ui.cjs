// UI checks for the POS screen (needs a running dev server and Playwright).
// Usage: node scripts/verify-pos-ui.cjs <url> <outDir>
const fs = require('fs');
const path = require('path');
const { AsyncLocalStorage } = require('async_hooks');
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
const caseOutput = new AsyncLocalStorage(); // lines of the case that is running
const check = (name, ok, detail = '') => {
  if (!ok) failures++;
  caseOutput.getStore().push(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && detail ? ` -- ${detail}` : ''}`);
};

/** Runs independent cases a few at a time and prints their results in list order. */
async function runCases(cases, limit = 4) {
  const results = [];
  let next = 0;
  let printed = 0;
  const worker = async () => {
    while (next < cases.length) {
      const index = next++;
      const { name, run } = cases[index];
      const lines = [];
      await caseOutput.run(lines, async () => {
        try {
          await run();
        } catch (error) {
          check(`${name}: runs to the end`, false, error.message);
        }
      });
      results[index] = lines;
      for (; results[printed]; printed++) results[printed].forEach((line) => console.log(line));
    }
  };
  await Promise.all(Array.from({ length: limit }, worker));
}

const PICTURE = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">
<rect width="400" height="300" fill="#d9c7a3"/><circle cx="200" cy="160" r="110" fill="#f6f1e6"/>
<circle cx="170" cy="140" r="48" fill="#5d8a4a"/><circle cx="240" cy="175" r="55" fill="#c4713b"/></svg>`;

/**
 * Logs in on a fresh browser context. `shopName`, `manyCategories` and `stockCases` edit the
 * data mirrored to localStorage; product images are aborted unless `pictures` is set.
 */
async function openPos(browser, { viewport, dark = false, shopName, pictures, manyCategories, stockCases }) {
  const context = await browser.newContext({ viewport });
  await context.route(
    (u) => u.host === 'localhost:54321',
    (route) => route.abort()
  );
  await context.route(
    (u) => u.host === 'images.unsplash.com',
    (route) => (pictures ? route.fulfill({ contentType: 'image/svg+xml', body: PICTURE }) : route.abort())
  );
  await context.addInitScript((d) => localStorage.setItem('pos_app_dark_mode', String(d)), dark);
  const page = await context.newPage();
  await page.goto(url);
  const userField = page.locator('input[type="text"]');
  await userField.waitFor();
  if (shopName !== undefined || manyCategories || stockCases) {
    await page.evaluate(({ name, many, stock }) => {
      const edit = (key, change) => {
        const full = `THAI_MULTI_POS_2026_${key}`;
        const data = JSON.parse(localStorage.getItem(full));
        localStorage.setItem(full, JSON.stringify(change(data)));
      };
      edit('settings', (settings) => {
        if (name !== null) settings.shopName = name;
        if (many) {
          for (let i = 1; i <= 15; i++) {
            settings.businesses.push({ ...settings.businesses[0], id: `extra-${i}`, shortName: `หมวดเสริม ${i}` });
          }
        }
        return settings;
      });
      if (stock) {
        edit('products', (products) =>
          products.map((p) =>
            p.code === 'FOD-002' ? { ...p, stockQuantity: 0 } : p.code === 'FOD-003' ? { ...p, image: '' } : p
          )
        );
      }
    }, { name: shopName ?? null, many: !!manyCategories, stock: !!stockCases });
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
  // The h1 button has a fixed height, so measure how its text is laid out, not its box
  const box = await title.locator('button').evaluate((el) => {
    const { whiteSpace, textOverflow } = getComputedStyle(el);
    const { scrollWidth, clientWidth, scrollHeight, clientHeight } = el;
    return { whiteSpace, textOverflow, scrollWidth, clientWidth, scrollHeight, clientHeight };
  });
  check(
    `${label}: shop name is one line with an ellipsis`,
    box.whiteSpace === 'nowrap' && box.textOverflow === 'ellipsis' && box.scrollHeight <= box.clientHeight,
    JSON.stringify(box)
  );
  if (label.endsWith('long-name')) {
    check(`${label}: long shop name is cut off`, box.scrollWidth > box.clientWidth, JSON.stringify(box));
  }
}

async function checkNameGoesHome(page, label) {
  await page.getByRole('button', { name: /^เมนูผู้ใช้/ }).click();
  await page.getByTestId('user-menu').getByRole('button', { name: /คลังสินค้า \(Stock\)/ }).click();
  await page.locator('header h1').click();
  const current = await page.getByRole('button', { name: /^เมนูผู้ใช้/ }).innerText();
  const home = await page.getByPlaceholder(/ค้นหาชื่อสินค้า/).count();
  check(`${label}: clicking the shop name goes to POS`, home === 1, current);
}

const cartCount = async (page) => parseInt(await page.getByText(/^\d+ รายการ$/).innerText(), 10);
const card = (page, code) => page.getByTestId('product-card').filter({ hasText: code });
const isFocused = (locator) => locator.evaluate((el) => el === document.activeElement);
/** Waits for the locator to disappear; false if it is still there after a second. */
const isGone = (locator) => locator.waitFor({ state: 'detached', timeout: 1000 }).then(() => true, () => false);
const moreButton = (page) => page.getByRole('button', { name: 'เพิ่มเติม' });
const MORE_ITEMS = ['ประวัติบิล/คืนสินค้า', 'เมนูด่วน', 'เพิ่มเมนู', 'คีย์ลัด'];

async function checkMoreMenu(page, label) {
  const button = moreButton(page);
  const visible = (await button.count()) === 1 && (await button.isVisible());
  check(`${label}: "เพิ่มเติม" button is visible`, visible);
  if (!visible) return;
  const menu = page.getByTestId('more-menu');

  await button.click();
  for (const item of MORE_ITEMS) {
    check(`${label}: more menu has "${item}"`, (await menu.getByRole('button', { name: item }).count()) === 1);
  }
  const box = await menu.boundingBox();
  const { width, height } = page.viewportSize();
  check(
    `${label}: more menu fits the screen`,
    box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height,
    JSON.stringify(box)
  );
  await page.waitForTimeout(250);
  await shot(page, `${label}-more`);

  await page.keyboard.press('Escape');
  check(`${label}: Escape closes the more menu`, (await menu.count()) === 0);
  await button.click();
  await page.mouse.click(5, height - 5);
  check(`${label}: click outside closes the more menu`, (await menu.count()) === 0);

  // Choosing an item closes the menu and opens its window
  await button.click();
  await menu.getByRole('button', { name: 'คีย์ลัด' }).click();
  const help = page.getByRole('heading', { name: /คีย์ลัด/ });
  check(`${label}: choosing an item closes the menu`, (await menu.count()) === 0);
  check(`${label}: "คีย์ลัด" opens the shortcut list`, (await help.count()) > 0);
  await page.keyboard.press('Escape');
  check(`${label}: Escape closes the shortcut list`, (await help.count()) === 0);

  // Focus: a mouse click leaves the button unfocused (scanner Enter), a keyboard pick returns to it
  await button.click();
  await button.click();
  check(`${label}: a mouse click does not leave "เพิ่มเติม" focused`, !(await isFocused(button)));
  await button.focus();
  await page.keyboard.press('Enter');
  await menu.getByRole('button', { name: 'คีย์ลัด' }).focus();
  await page.keyboard.press('Enter');
  await help.waitFor();
  check(`${label}: a keyboard pick returns focus to "เพิ่มเติม"`, await isFocused(button));
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await isGone(help);

  await button.focus();
  await page.keyboard.press('Enter');
  for (let i = 0; i <= MORE_ITEMS.length; i++) await page.keyboard.press('Tab');
  check(`${label}: tabbing out closes the more menu`, await isGone(menu));

  // A window opened by a shortcut lies above the menu: the menu must not stay open under it
  await button.click();
  await page.keyboard.press('F1');
  check(`${label}: a shortcut window closes the more menu`, (await menu.count()) === 0);
  await page.waitForTimeout(100); // let the key listener pick up the new state
  await page.keyboard.press('Escape');
  check(`${label}: one Escape then closes that window`, (await help.count()) === 0);
}

async function checkShortcuts(page, label) {
  await page.keyboard.press('F2');
  check(`${label}: F2 focuses the search box`, await isFocused(page.getByPlaceholder(/ค้นหาชื่อสินค้า/)));
  await page.keyboard.press('F3');
  check(`${label}: F3 focuses the barcode box`, await isFocused(page.getByPlaceholder(/สแกน Barcode/)));
  await page.keyboard.press('Alt+2');
  const first = page.getByTestId('category-row').getByRole('button').nth(1);
  check(
    `${label}: Alt+2 selects the first category`,
    (await first.count()) === 1 && (await first.getAttribute('aria-pressed')) === 'true'
  );
  await page.keyboard.press('Alt+1');
}

async function checkCards(page, label, columns) {
  const cards = page.getByTestId('product-card');
  const found = await cards.count();
  check(`${label}: product cards are shown`, found > 4, `found ${found}`);
  if (found <= 4) return;

  const tops = await cards.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
  const perRow = tops.filter((top) => top === tops[0]).length;
  check(`${label}: ${columns} cards per row`, perRow === columns, `got ${perRow}`);
  await page.waitForTimeout(500); // image load errors arrive asynchronously
  const broken = await cards.locator('img').evaluateAll((els) => els.filter((el) => el.complete && !el.naturalWidth).length);
  check(`${label}: no broken images`, broken === 0, `${broken} broken`);
  check(
    `${label}: failed image shows the placeholder`,
    (await card(page, 'FOD-001').getByTestId('image-placeholder').count()) === 1
  );
  check(
    `${label}: missing image shows the placeholder`,
    (await card(page, 'FOD-003').getByTestId('image-placeholder').count()) === 1
  );
  const gap = await page.evaluate(() => {
    const chip = document.querySelector('[data-testid="category-row"] button').getBoundingClientRect();
    return document.querySelector('[data-testid="product-card"]').getBoundingClientRect().top - chip.bottom;
  });
  check(`${label}: space between categories and cards`, gap >= 12, `${gap}px`);
  const innerScroll = await cards.first().evaluate((el) => {
    for (let box = el.parentElement; box !== document.body; box = box.parentElement) {
      if (box.scrollHeight > box.clientHeight + 1 && getComputedStyle(box).overflowY === 'auto') return true;
    }
    return false;
  });
  const isDesktop = page.viewportSize().width >= 1024;
  check(`${label}: ${isDesktop ? 'products scroll in their own box' : 'the page scrolls the products'}`, innerScroll === isDesktop);
  const plus = await card(page, 'FOD-001').getByTestId('add-icon').boundingBox();
  check(`${label}: + button is 36px`, Math.round(plus.width) === 36 && Math.round(plus.height) === 36, JSON.stringify(plus));

  const barcode = page.getByPlaceholder(/สแกน Barcode/);
  const start = await cartCount(page);
  await card(page, 'FOD-002').click({ force: true });
  check(`${label}: sold-out product cannot be added`, (await cartCount(page)) === start);

  await barcode.fill('FOD-004');
  await barcode.press('Enter');
  check(`${label}: barcode + Enter adds to the cart`, (await cartCount(page)) === start + 1);

  await card(page, 'FOD-001').click();
  await page.keyboard.press('Enter');
  check(`${label}: clicking a card adds it`, (await cartCount(page)) === start + 2);
  check(
    `${label}: a mouse click leaves no card focused (scanner Enter is harmless)`,
    await page.evaluate(() => !document.activeElement.closest('[data-testid="product-card"]'))
  );

  await card(page, 'FOD-003').focus();
  await page.keyboard.press('Enter');
  check(`${label}: Enter on a focused card adds it`, (await cartCount(page)) === start + 3);

  await card(page, 'CNB-001').click();
  const picker = page.getByRole('heading', { name: /ระบุน้ำหนักกัญชา/ });
  check(`${label}: cannabis card opens the weight picker`, (await picker.count()) === 1);
  await page.waitForTimeout(100); // let the key listener pick up the new state
  await page.keyboard.press('Escape');
  check(`${label}: Escape closes the weight picker`, await isGone(picker));
}

async function checkCategories(page, label) {
  const row = page.getByTestId('category-row');
  if ((await row.count()) !== 1) return check(`${label}: category row exists`, false);
  const size = () =>
    row.evaluate((el) => ({
      scrolls: el.scrollWidth > el.clientWidth,
      height: el.getBoundingClientRect().height,
      pageWide: document.documentElement.scrollWidth > innerWidth,
    }));
  const before = await size();
  check(`${label}: many categories stay on one scrolling row`, before.scrolls && before.height <= 64, JSON.stringify(before));
  check(`${label}: page does not scroll sideways`, !before.pageWide);
  await page.keyboard.press('Alt+9');
  await page.waitForTimeout(100);
  const inView = await row.evaluate((el) => {
    const chip = el.querySelector('[aria-pressed="true"]').getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return chip.left >= box.left - 0.5 && chip.right <= box.right + 0.5;
  });
  check(`${label}: Alt+9 scrolls the chosen category into view`, inView);
  await shot(page, `${label}-categories`);
}

async function checkCashier(page, label) {
  await page.getByRole('button', { name: /^เมนูผู้ใช้/ }).click();
  await page.getByTestId('user-menu').locator('button[aria-pressed]', { hasText: 'cashier' }).first().click();
  if ((await moreButton(page).count()) !== 1) return check(`${label}: cashier more menu`, false, 'no button');
  await moreButton(page).click();
  const menu = page.getByTestId('more-menu');
  for (const item of ['ประวัติบิล/คืนสินค้า', 'เพิ่มเมนู']) {
    const text = await menu.getByRole('button', { name: item }).innerText();
    check(`${label}: cashier sees the PIN hint on "${item}"`, text.includes('PIN'), text);
  }
  await page.waitForTimeout(250);
  await shot(page, `${label}-more`);
  await menu.getByRole('button', { name: 'เพิ่มเมนู' }).click();
  const auth = page.getByText('อนุมัติสร้างสินค้า / แก้ไขราคา');
  check(`${label}: cashier "เพิ่มเมนู" asks for a manager`, (await auth.count()) > 0);
}

/** Every case logs in on its own browser context, so cases can run side by side. */
function listCases(browser) {
  const cases = [];
  const add = (name, options, run) =>
    cases.push({
      name,
      run: async () => {
        const { context, page } = await openPos(browser, options);
        try {
          await run(page, name);
        } finally {
          await context.close();
        }
      },
    });

  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    const columns = size === 'desktop' ? 4 : 2;
    for (const dark of [false, true]) {
      const label = `${size}-${dark ? 'dark' : 'light'}`;
      add(label, { viewport, dark }, async (page) => {
        await shot(page, label);
        await checkLayout(page, label);
        await checkUserMenu(page, label);
        await checkInfoModal(page, label);
        await checkNameGoesHome(page, label);
      });
      add(label, { viewport, dark, stockCases: true }, async (page) => {
        await checkMoreMenu(page, label);
        if (!dark) {
          await checkShortcuts(page, label);
          await checkCards(page, label, columns);
        }
      });
      add(label, { viewport, dark, stockCases: true, pictures: true }, async (page) => {
        await page.locator('[data-testid="product-card"] img').first().waitFor();
        await page.waitForTimeout(500);
        await shot(page, `${label}-pictures`);
      });
      add(`${label}-cashier`, { viewport, dark }, checkCashier);
    }

    add(`${size}-many`, { viewport, manyCategories: true }, checkCategories);

    const names = {
      'long-name': 'ร้านสมุนไพรและเครื่องดื่มเพื่อสุขภาพครบวงจร สาขาสุขุมวิท '.repeat(3),
      'empty-name': '',
    };
    for (const [kind, shopName] of Object.entries(names)) {
      add(`${size}-${kind}`, { viewport, shopName }, async (page, label) => {
        await shot(page, label);
        await checkLayout(page, label);
        await checkShopName(page, label, shopName || 'THAI MULTI BUSINESS POS');
      });
    }
  }
  return cases;
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  try {
    await runCases(listCases(browser));
  } finally {
    await browser.close();
  }
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
