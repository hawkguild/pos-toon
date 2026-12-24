// UI checks for the POS screen (needs a running dev server, Playwright and poppler's pdftotext and pdftoppm).
// Usage: node scripts/verify-pos-ui.cjs <url> <outDir> [pattern for the case names]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { AsyncLocalStorage } = require('async_hooks');
const { chromium } = require('playwright');

const [url, outDir, only = ''] = process.argv.slice(2);
if (!url || !outDir) {
  console.error('Usage: node scripts/verify-pos-ui.cjs <url> <outDir>');
  process.exit(2);
}

const VIEWPORTS = {
  desktop: { width: 1366, height: 768 },
  mobile: { width: 390, height: 844 },
};

const seed = fs.readFileSync(path.join(__dirname, '../src/data/initialData.ts'), 'utf8');
const accounts = Object.fromEntries([...seed.matchAll(/username: '(\w+)', password: '([^']+)'.*?pin: '(\d+)'/g)]
  .map(([, username, password, pin]) => [username, { password, pin }]));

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
 * Logs in on a fresh browser context. `shopName`, `manyCategories`, `manyProducts`, `cartItems` and `stockCases` edit the
 * data mirrored to localStorage; product images are aborted unless `pictures` is set.
 */
async function openPos(browser, { viewport, dark = false, shopName, pictures, manyCategories, manyProducts, cartItems, stockCases, username = 'admin' }) {
  const context = await browser.newContext({ viewport });
  context.setDefaultTimeout(10000);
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
  if (shopName !== undefined || manyCategories || manyProducts || cartItems || stockCases) {
    await page.evaluate(({ name, many, products60, inCart, stock }) => {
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
      if (inCart) {
        const items = Array.from({ length: inCart }, (_, i) => {
          const no = String(i + 1).padStart(2, '0');
          const lot = i % 3 === 0 ? { lotNumber: `LOT-${no}` } : {}; // a second line on every third row
          return {
            id: `seed-${no}`, productId: `seed-${no}`, productName: `ITEM-${no}`, category: 'other',
            price: 10, cost: 1, quantity: 1, unit: 'pcs', discount: 0, subtotal: 10, ...lot,
          };
        });
        localStorage.setItem('THAI_MULTI_POS_2026_cart', JSON.stringify(items));
      }
      if (products60) {
        edit('products', (products) =>
          Array.from({ length: 60 }, (_, i) =>
            i < products.length ? products[i] : { ...products[i % products.length], id: `extra-${i}`, code: `X-${i}` }
          )
        );
      }
      if (stock) {
        edit('products', (products) =>
          products.map((p) =>
            p.code === 'FOD-002' ? { ...p, stockQuantity: 0 } : p.code === 'FOD-003' ? { ...p, image: '' } : p
          )
        );
      }
    }, { name: shopName ?? null, many: !!manyCategories, products60: !!manyProducts, inCart: cartItems || 0, stock: !!stockCases });
    await page.reload();
  }
  await userField.fill(username);
  await page.locator('input[type="password"]').fill(accounts[username].password);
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
/** Waits for the locator to disappear; false if it is still there after `timeout` ms. */
const isGone = (locator, timeout = 1000) => locator.waitFor({ state: 'detached', timeout }).then(() => true, () => false);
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
  check(`${label}: a shortcut window closes the more menu`, await isGone(menu));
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

/** True when the locator's whole box is on the screen and nothing covers its centre. */
async function isReachable(locator) {
  if ((await locator.count()) !== 1 || !(await locator.isVisible())) return false;
  return locator.evaluate((el) => {
    const { left, top, right, bottom } = el.getBoundingClientRect();
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight && el.contains(hit);
  });
}

const cartPanel = (page) => page.getByTestId('cart-panel');
const cartBar = (page) => page.getByTestId('cart-bar');
const backdrop = (page) => page.getByTestId('cart-backdrop');
const checkoutButton = (page) => page.locator('button', { hasText: /^ชำระเงิน/ });
const netTotal = (page) => page.getByTestId('net-total').textContent();
const paymentTitle = (page) => page.getByRole('heading', { name: /Checkout Gateway/ });
const receiptTitle = (page) => page.getByRole('heading', { name: /ชำระเงินสำเร็จ/ });
const settle = (page) => page.waitForTimeout(300); // sheet animation and key listener
const scrollPage = (page, top) => page.evaluate((y) => window.scrollTo(0, y), top);
const CART_CODES = ['FOD-001', 'FOD-003', 'FOD-004', 'KTM-001', 'GEN-001'];

/** Five products and one gram of cannabis, by clicking the cards. */
async function fillCart(page, { taggedFirst = false } = {}) {
  const codes = [...CART_CODES, 'CNB-001'];
  if (taggedFirst) codes.reverse(); // items with a lot or batch tag, the tallest, come early
  for (const code of codes) {
    await card(page, code).click();
    if (code === 'CNB-001') await page.getByRole('button', { name: /^เพิ่มลงตะกร้า/ }).click();
  }
  await scrollPage(page, 0);
}

/** With the cannabis panel and promotion banner showing, before any scrolling in the cart. */
async function checkItemsInView(page, label) {
  const seen = await page.getByTestId('cart-scroll').evaluate((el) => {
    el.scrollTop = 0;
    const box = el.getBoundingClientRect();
    const inside = (node) => {
      const { top, bottom, height } = node.getBoundingClientRect();
      return height > 0 && top >= box.top && bottom <= box.bottom;
    };
    const names = [...el.querySelectorAll('h4')];
    const button = (text) => [...el.querySelectorAll('button')].filter((b) => b.textContent.includes(text));
    return {
      items: names.filter((name) => inside(name.closest('li'))).length,
      banner: button('ดูโปร').some(inside),
      age: [...el.querySelectorAll('label')].some((l) => l.textContent.includes('จำหน่ายแก่สตรีมีครรภ์') && inside(l)),
      prescription: inside(el.querySelector('input[type="text"]')),
    };
  });
  check(`${label}: banner, age check and prescription field show without scrolling`,
    seen.banner && seen.age && seen.prescription, JSON.stringify(seen));
  check(`${label}: 2 complete items show without scrolling`, seen.items >= 2, JSON.stringify(seen));
}

/** Pays the open cart in cash up to the receipt, then closes the receipt. */
async function checkCashSale(page, label) {
  const total = (await netTotal(page)).trim();
  await checkoutButton(page).click();
  const received = page.locator('input[type="number"]');
  await received.fill('2000');
  const change = 2000 - Number(total.replace(/[฿,]/g, ''));
  const payment = page.locator('.fixed', { has: paymentTitle(page) });
  const paymentText = await payment.innerText();
  check(`${label}: payment window shows the net total and the change`,
    paymentText.includes(total) && paymentText.includes(`฿${change.toLocaleString()}`), `total ${total}, change ${change}`);
  await payment.getByRole('button', { name: /ยืนยันการชำระเงิน/ }).click();
  const receipt = page.locator('.fixed', { has: receiptTitle(page) });
  await receipt.waitFor({ timeout: 3000 });
  const text = await receipt.innerText();
  check(`${label}: cash sale reaches the receipt`, text.includes(total.replace('฿', '')), `no ${total} in the receipt`);
  check(`${label}: receipt shows the cash received above the change`,
    new RegExp(`รับเงินมา:\\s*฿2,000\\s*เงินทอน:\\s*฿${change.toLocaleString()}\\b`).test(text));
  check(`${label}: the sale empties the cart`, (await cartCount(page)) === 0);
  return receipt;
}

async function checkDesktopCart(page, label) {
  if ((await cartPanel(page).count()) !== 1) check(`${label}: cart panel exists`, false);
  check(`${label}: no cart bar on a wide screen`, !(await cartBar(page).isVisible()));
  await shot(page, `${label}-empty`);
  await fillCart(page);
  await settle(page);
  await shot(page, `${label}-cart`);
  check(`${label}: six items in the cart`, (await cartCount(page)) === 6);
  await checkItemsInView(page, label);

  const button = checkoutButton(page);
  const headerBottom = await page.locator('header').evaluate((el) => el.getBoundingClientRect().bottom);
  for (const [place, y] of [['top', 0], ['bottom', 99999]]) {
    await scrollPage(page, y);
    check(`${label}: checkout button is on screen, page at ${place}`, await isReachable(button));
    const box = await cartPanel(page).boundingBox();
    check(`${label}: whole cart is on screen, page at ${place}`,
      !!box && box.y >= headerBottom && box.y + box.height <= page.viewportSize().height, JSON.stringify(box));
  }
  await scrollPage(page, 0);
  check(`${label}: checkout button shows the net total`,
    (await button.textContent()).includes(await netTotal(page)), await button.textContent());
  check(`${label}: cart items scroll inside the panel`,
    await page.getByTestId('cart-scroll').evaluate((el) => el.scrollHeight > el.clientHeight));

  // Should anything make the page taller than the screen, the cart stays put
  await page.getByTestId('category-row').evaluate((el) => (el.parentElement.style.minHeight = '2000px'));
  await scrollPage(page, 600);
  const stuck = await cartPanel(page).boundingBox();
  check(`${label}: cart sticks below the header on a tall page`, !!stuck && Math.round(stuck.y) === 80, JSON.stringify(stuck));
  await page.getByTestId('category-row').evaluate((el) => (el.parentElement.style.minHeight = ''));
  await scrollPage(page, 0);
}

async function checkCartControls(page, label) {
  await card(page, 'FOD-001').click();
  const plus = page.getByRole('button', { name: /^เพิ่มจำนวน กะเพราหมูสับ/ });
  const minus = page.getByRole('button', { name: /^ลดจำนวน กะเพราหมูสับ/ });
  const size = await plus.boundingBox();
  check(`${label}: quantity buttons are 32px`, size.width === 32 && size.height === 32, JSON.stringify(size));
  const quantity = page.getByTestId('cart-quantity');
  const before = await quantity.textContent();
  await plus.click();
  const after = await quantity.textContent();
  check(`${label}: + adds one and keeps the unit`, /^1 \S+/.test(before) && after === before.replace('1', '2'), `${before} -> ${after}`);
  await page.keyboard.press('Enter');
  check(`${label}: a scanner's Enter after clicking + changes nothing`, (await quantity.textContent()) === after, await quantity.textContent());
  while ((await quantity.textContent()) !== after) await minus.click();
  await plus.press('Enter');
  check(`${label}: + keeps focus for the keyboard`, await isFocused(plus));
  await minus.click();
  await page.keyboard.press('Enter');
  check(`${label}: a scanner's Enter after clicking - changes nothing`,
    (await cartCount(page)) === 1 && (await quantity.textContent()) === after);
  await minus.click();
  check(`${label}: - takes one off`, (await quantity.textContent()) === before);
  await page.getByRole('button', { name: /^ลบ กะเพราหมูสับ/ }).click();
  check(`${label}: remove empties the cart`, (await cartCount(page)) === 0);
  check(`${label}: empty cart cannot be paid`, await checkoutButton(page).isDisabled());

  await fillCart(page, { taggedFirst: true });
  await checkItemsInView(page, `${label}, tagged items first`);
  const age = page.getByRole('checkbox');
  await age.uncheck();
  check(`${label}: cannabis without the age check cannot be paid`,
    (await checkoutButton(page).isDisabled()) && (await page.getByRole('button', { name: /QR พร้อมเพย์/ }).isDisabled()));
  await age.check();

  await page.keyboard.press('Alt+c');
  const select = cartPanel(page).locator('select');
  check(`${label}: Alt+C focuses the customer select`, await isFocused(select));
  check(`${label}: customer select shows the Alt+C hint`,
    (await select.locator('..').innerText()).includes('Alt+C'));
  const toast = page.getByTestId('shortcut-toast');
  const [t, b] = [await toast.boundingBox(), await checkoutButton(page).boundingBox()];
  check(`${label}: shortcut toast does not cover the checkout button`,
    t.x + t.width <= b.x || t.y + t.height <= b.y, JSON.stringify({ t, b }));

  await select.selectOption({ index: 1 });
  const memberName = (await select.locator('option:checked').textContent()).trim().split(' (')[0];
  const receipt = await checkCashSale(page, label); // clears the select
  check(`${label}: the chosen member is on the receipt`, (await receipt.innerText()).includes(memberName));
  await shot(page, `${label}-receipt`);
  check(`${label}: shortcut toast goes away by itself`, await isGone(toast, 3000));
}

const scrollLocked = (page) => page.evaluate(() => getComputedStyle(document.body).overflowY === 'hidden');

async function checkMobileCart(page, label) {
  const bar = cartBar(page);
  if ((await bar.count()) !== 1) return check(`${label}: cart bar exists`, false);
  check(`${label}: empty cart bar`, /ตะกร้า · 0 รายการ\s*฿0$/.test((await bar.innerText()).trim()), await bar.innerText());
  check(`${label}: cart is hidden until opened`, !(await cartPanel(page).isVisible()));
  await scrollPage(page, 99999);
  const [footer, barBox] = [await page.locator('footer').boundingBox(), await bar.boundingBox()];
  check(`${label}: bar does not cover the footer`, footer.y + footer.height <= barBox.y + 0.5, JSON.stringify({ footer, barBox }));
  await shot(page, `${label}-bottom`);
  await scrollPage(page, 0);
  await shot(page, `${label}-empty`);
  await bar.click();
  await settle(page);
  await shot(page, `${label}-sheet-empty`);
  await page.keyboard.press('Escape');

  await fillCart(page);
  check(`${label}: cart bar is on screen`, await isReachable(bar));
  const text = (await bar.innerText()).trim();
  check(`${label}: cart bar shows the count and net total`,
    text.includes('ตะกร้า · 6 รายการ') && text.endsWith(await netTotal(page)), `${text} / ${await netTotal(page)}`);
  await shot(page, `${label}-bar`);

  await scrollPage(page, 200);
  await bar.click();
  await settle(page);
  const dialog = page.getByRole('dialog', { name: /รายการขาย/ });
  check(`${label}: the bar opens a labelled modal dialog`,
    (await dialog.count()) === 1 && (await dialog.getAttribute('aria-modal')) === 'true');
  check(`${label}: focus moves into the sheet`, await cartPanel(page).evaluate((el) => el.contains(document.activeElement)));
  check(`${label}: checkout button is on screen in the sheet`, await isReachable(checkoutButton(page)));
  await shot(page, `${label}-sheet`);
  await page.mouse.move(195, 80);
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(100);
  check(`${label}: page behind the sheet does not scroll`,
    (await scrollLocked(page)) && (await page.evaluate(() => scrollY)) === 200, `scrollY ${await page.evaluate(() => scrollY)}`);
  let left = false;
  for (let i = 0; i < 40 && !left; i++) {
    await page.keyboard.press('Tab');
    left = await page.evaluate(() => {
      const el = document.activeElement;
      return el !== document.body && !el.closest('[data-testid="cart-panel"]');
    });
  }
  check(`${label}: Tab does not reach the page behind the sheet`, !left);
  await page.getByTestId('cart-scroll').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await shot(page, `${label}-sheet-end`);
  const close = page.getByRole('button', { name: 'ปิดตะกร้า' });
  check(`${label}: close button stays on screen when the items are scrolled`, await isReachable(close));

  const closings = [
    ['close button', () => close.click(), false],
    ['backdrop', () => page.mouse.click(195, 100), false],
    ['Escape', () => page.keyboard.press('Escape'), true],
    ['Enter on the close button', () => close.press('Enter'), true],
  ];
  for (const [name, act, byKeyboard] of closings) {
    if (!(await cartPanel(page).isVisible())) await bar.click();
    await settle(page);
    await act();
    check(`${label}: ${name} closes the sheet`,
      !(await cartPanel(page).isVisible()) && (await backdrop(page).count()) === 0 && !(await scrollLocked(page)));
    if (byKeyboard) {
      check(`${label}: focus returns to the bar (${name})`, await isFocused(bar));
    } else {
      await page.keyboard.press('Enter');
      check(`${label}: a scanner's Enter does not reopen the sheet (${name})`, !(await cartPanel(page).isVisible()));
    }
  }
}

/** Windows opened from the sheet lie above it, and Escape closes one layer at a time. */
async function checkSheetLayers(page, label) {
  if ((await cartBar(page).count()) !== 1) return check(`${label}: cart bar exists`, false);
  await fillCart(page);
  await cartBar(page).click();
  await settle(page);
  const panel = cartPanel(page);
  const windows = [
    ['payment', () => checkoutButton(page).click(), paymentTitle(page), true],
    ['QR', () => panel.getByRole('button', { name: /QR พร้อมเพย์/ }).click(), page.getByRole('heading', { name: /Thai QR/ }), true],
    ['promotion', () => panel.getByRole('button', { name: /^โปรโมชั่น/ }).click(), page.getByRole('heading', { name: /Promotions/ }), false],
    ['shortcut list', () => page.keyboard.press('F1'), page.getByRole('heading', { name: /คีย์ลัดหน้าจอขาย/ }), true],
  ];
  for (const [name, open, title, closesOnEscape] of windows) {
    await open();
    await title.waitFor();
    await settle(page);
    check(`${label}: ${name} window lies above the sheet`, await isReachable(title));
    if (name === 'payment') await shot(page, `${label}-payment`);
    await page.keyboard.press('Escape');
    if (closesOnEscape) check(`${label}: Escape closes the ${name} window`, await isGone(title));
    check(`${label}: Escape on the ${name} window keeps the sheet`, await panel.isVisible());
    if (!closesOnEscape) await page.locator('.fixed', { has: title }).getByRole('button').first().click();
    await settle(page);
  }
  await page.keyboard.press('Escape');
  check(`${label}: a last Escape closes the sheet`, !(await panel.isVisible()));

  await page.keyboard.press('Alt+c');
  check(`${label}: Alt+C opens the sheet on the customer select`,
    (await panel.isVisible()) && (await isFocused(panel.locator('select'))));
  await settle(page);
  const toast = page.getByTestId('shortcut-toast');
  const [t, b] = [await toast.boundingBox(), await checkoutButton(page).boundingBox()];
  check(`${label}: shortcut toast does not cover the checkout button`, t.y + t.height <= b.y, JSON.stringify({ t, b }));
  await page.keyboard.press('F3');
  check(`${label}: F3 leaves the sheet for the barcode box`,
    !(await panel.isVisible()) && (await isFocused(page.getByPlaceholder(/สแกน Barcode/))));

  await cartBar(page).click();
  await settle(page);
  await page.setViewportSize(VIEWPORTS.desktop);
  await settle(page);
  const box = await panel.boundingBox();
  check(`${label}: widening the screen puts the cart in the right column`,
    box && box.x > 683 && box.x + box.width <= 1366 && box.width < 600, JSON.stringify(box));
  check(`${label}: widening leaves no backdrop, scroll lock or dialog`,
    (await backdrop(page).count()) === 0 &&
      !(await scrollLocked(page)) &&
      (await page.getByRole('dialog').count()) === 0 &&
      (await page.locator('[inert]').count()) === 0);
  await shot(page, `${label}-widened`);
  await page.setViewportSize(VIEWPORTS.mobile);
  await settle(page);
  check(`${label}: narrowing again starts with the sheet closed`, !(await panel.isVisible()));

  await cartBar(page).click();
  await settle(page);
  const receipt = await checkCashSale(page, label);
  check(`${label}: the sheet is closed under the receipt`, !(await panel.isVisible()) && !(await scrollLocked(page)));
  await shot(page, `${label}-receipt`);
  await receipt.getByRole('button').first().click();
  check(`${label}: bar is empty after the sale`, (await cartBar(page).innerText()).includes('0 รายการ'));
}

/** Text of each page of the printed screen. */
async function printedPages(page, file, options) {
  const target = path.join(outDir, `${file}.pdf`);
  await page.pdf({ path: target, printBackground: true, ...options });
  return execFileSync('pdftotext', ['-layout', target, '-'], { encoding: 'utf8' }).split('\f').slice(0, -1);
}

const PAPERS = [
  ['80x200mm', { width: '80mm', height: '200mm' }],
  ['80x297mm', { width: '80mm', height: '297mm' }],
  ['A4', { format: 'A4' }],
];

/** A page starts with 9pt of padding, but an emoji may rise 2pt above its line. */
const TOP_GAP = 6;

/** Renders one PDF page at 1 pixel per point: the first row with ink, and the share of white pixels. */
function renderedPage(file, number) {
  const image = execFileSync('pdftoppm', ['-gray', '-r', '72', '-f', `${number}`, '-l', `${number}`, path.join(outDir, `${file}.pdf`)], { maxBuffer: 1e8 });
  const [head, width] = image.subarray(0, 40).toString('latin1').match(/^P5\s+(\d+)\s+\d+\s+255\s/);
  const pixels = image.subarray(head.length);
  return {
    top: Math.floor(pixels.findIndex((v) => v < 200) / Number(width)),
    white: pixels.reduce((sum, v) => sum + (v > 240 ? 1 : 0), 0) / pixels.length,
  };
}

/** In dark mode the paper is still white: all printed text needs a contrast of 7:1 on its own background. */
async function checkDarkPrint(page, label) {
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(300);
  const pale = await page.locator('.printable-receipt, .printable-document').evaluate((root) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const paint = (colors) => { // resolves any colour syntax, painted on white paper
      canvas.fillStyle = '#fff';
      canvas.fillRect(0, 0, 1, 1);
      for (const color of colors) { canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1); }
      const [red, green, blue] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const found = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent.trim();
      const element = walker.currentNode.parentElement;
      if (!text || !element.getClientRects().length) continue;
      const backgrounds = [];
      for (let el = element; ; el = el.parentElement) {
        backgrounds.unshift(getComputedStyle(el).backgroundColor);
        if (el === root) break;
      }
      const back = paint(backgrounds);
      const front = paint([...backgrounds, getComputedStyle(element).color]);
      const contrast = (Math.max(back, front) + 0.05) / (Math.min(back, front) + 0.05);
      if (contrast < 7 || back < 0.8) found.push(`${text.slice(0, 20)} ${contrast.toFixed(1)}`);
    }
    return found;
  });
  await page.emulateMedia({ media: null });
  await printedPages(page, `${label}-dark`, PAPERS[0][1]);
  const { white } = renderedPage(`${label}-dark`, 1);
  check(`${label}: dark mode prints on white paper`, white > 0.8, `${Math.round(white * 100)}% white`);
  check(`${label}: dark mode prints dark text on white`, pale.length === 0, `${pale.length} pale: ${pale.slice(0, 4).join(', ')}`);
}

async function openTab(page, name) {
  await page.locator('header button').filter({ hasText: 'ผู้ดูแลระบบ' }).first().click();
  await page.locator('header').getByRole('button', { name }).last().click();
}

async function checkDailySlip(page, label) {
  await checkCashSale(page, label);
  await page.getByRole('button', { name: 'ปิดหน้าต่าง' }).click();
  await openTab(page, /รายงาน & บัญชี/);
  await page.getByRole('button', { name: 'พิมพ์สลิปสรุปยอดขาย' }).first().click();
  await page.locator('.printable-receipt').waitFor();
  for (const [paper, options] of [...PAPERS, ['80x100mm', { width: '80mm', height: '100mm' }]]) {
    const file = `${label}-${paper}`;
    const pages = await printedPages(page, file, options);
    const text = pages.join('\n');
    const wrong = Object.entries({
      title: /DAILY SALES SUMMARY REPORT/g,
      'net profit': /กำไรประมาณการสุทธิ/g,
      'last line': /AI Studio Multi-Business POS Accounting/g,
    }).map(([name, pattern]) => [name, (text.match(pattern) || []).length]).filter(([, count]) => count !== 1);
    check(`${label}: ${paper} prints the slip once, to its last line`, wrong.length === 0, `${pages.length} pages; ${wrong.map(([n, c]) => `${n} x${c}`).join(', ')}`);
    check(`${label}: ${paper} has no empty page`, pages.every((p) => p.trim()) && (paper !== 'A4' || pages.length === 1), `${pages.length} pages`);
    const lonely = pages.filter((p) => /^\[ .* \]$/.test(p.trim().split('\n').pop().trim()));
    check(`${label}: ${paper} leaves no heading alone at the end of a page`, lonely.length === 0);
    if (pages.length > 1) {
      const gap = renderedPage(file, 2).top;
      check(`${label}: ${paper} page 2 keeps a top gap`, gap >= TOP_GAP, `${gap}pt`);
    }
  }
}

/** A document prints complete on receipt paper and A4, without its buttons and without empty pages. */
async function checkDocument(page, label, expected) {
  for (const [paper, options] of PAPERS) {
    const pages = await printedPages(page, `${label}-${paper}`, options);
    // -raw keeps the lines of a table cell together; a line end may drop a hyphen
    const bare = (value) => value.replace(/[\s-]+/g, '');
    const text = bare(execFileSync('pdftotext', ['-raw', path.join(outDir, `${label}-${paper}.pdf`), '-'], { encoding: 'utf8' }));
    const missing = expected.filter((part) => !text.includes(bare(part)));
    check(`${label}: ${paper} prints the whole document`, missing.length === 0, `missing ${missing.join(', ')}`);
    check(`${label}: ${paper} has no empty page`, pages.length > 0 && pages.every((p) => p.trim()), `${pages.length} pages`);
    check(`${label}: ${paper} leaves the buttons out`, !/สั่งพิมพ์|พิมพ์รายงาน|พิมพ์เอกสาร|ปิดหน้าต่าง/.test(text));
  }
  const { width, height } = page.viewportSize();
  await page.emulateMedia({ media: 'print' });
  for (const paperWidth of [302, 794]) {
    await page.setViewportSize({ width: paperWidth, height: 755 });
    const outside = await page.evaluate((limit) => {
      const found = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.textContent.trim() || getComputedStyle(node.parentElement).visibility !== 'visible') continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        if ([...range.getClientRects()].some((box) => box.right > limit + 0.5 || box.left < -0.5)) found.push(node.textContent.trim().slice(0, 20));
      }
      return found;
    }, paperWidth);
    check(`${label}: no text is cut at the edge of ${paperWidth}px paper`, outside.length === 0, outside.slice(0, 5).join(', '));
  }
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ media: null });
}

async function checkOtherPrints(page, label) {
  await openTab(page, /กัญชา \(Compliance\)/);
  await page.locator('main button').filter({ hasText: /รายงาน/ }).first().click();
  await page.getByText('พิมพ์รายงานส่งกรมฯ').waitFor();
  const cells = await page.locator('main table tbody tr').last().locator('td').allInnerTexts();
  await checkDocument(page, `${label}-cannabis`, ['แบบรายงานการรับ', ...cells, 'ผู้รับผิดชอบ']);
  await checkDarkPrint(page, `${label}-cannabis`);
  await openTab(page, /ซัพพลายเออร์/);
  await page.getByRole('button', { name: 'พิมพ์รายงาน Traceability' }).click();
  const lot = await page.locator('.fixed table tbody tr').last().locator('td').allInnerTexts();
  check(`${label}: suppliers window has lots to print`, lot.length === 5);
  await checkDocument(page, `${label}-suppliers`, ['THAI MULTI BUSINESS CENTER', ...lot, 'ตราประทับสถานประกอบการ']);
  await checkDarkPrint(page, `${label}-suppliers`);
  await page.getByRole('button', { name: 'ปิดหน้าต่าง' }).click();
  await openTab(page, /แหล่งที่มาวัตถุดิบ/);
  await page.getByTitle(/พิมพ์เอกสารรับรองย้อนกลับ/).first().click();
  await checkDocument(page, `${label}-traceability`, ['CERTIFICATE OF RAW MATERIAL ORIGIN', 'SCAN TO VERIFY ORIGIN', 'คำรับรองความถูกต้อง', 'ลงนามผู้ดูแลแหล่งปลูก']);
  await checkDarkPrint(page, `${label}-traceability`);
}

/** Ctrl+P with nothing to print open: one page that says what to do. */
async function checkNothingToPrint(page, label) {
  for (const tab of ['POS', /รายงาน & บัญชี/]) {
    if (tab !== 'POS') await openTab(page, tab);
    for (const [paper, options] of PAPERS) {
      const pages = await printedPages(page, `${label}-${paper}`, options);
      check(`${label}: ${tab} ${paper} is one page with a hint`, pages.length === 1 && /ก่อนสั่งพิมพ์/.test(pages[0]), `${pages.length} pages`);
    }
  }
}

/** The print button opens the print dialog once, and no second window. */
async function checkPrintButton(page, label) {
  await card(page, 'FOD-001').click();
  await checkCashSale(page, label);
  await page.evaluate(() => {
    window.calls = [];
    window.print = () => window.calls.push('print');
    window.open = () => { window.calls.push('open'); return null; };
  });
  await page.getByRole('button', { name: /^พิมพ์/ }).click();
  const calls = await page.evaluate(() => window.calls);
  check(`${label}: one print dialog and no second window`, calls.join() === 'print', calls.join());
}

/** Text or buttons wider than their box, inside `locator`. */
const overflowing = (locator) => locator.evaluate((root) => [root, ...root.querySelectorAll('*')]
  .filter((el) => el.clientWidth && el.tagName !== 'INPUT' && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).position !== 'absolute')
  .map((el) => `${el.tagName} ${el.textContent.trim().slice(0, 20)}`));

async function checkPaymentWindow(page, label) {
  await card(page, 'FOD-001').click();
  await cartBar(page).click();
  await settle(page);
  await checkoutButton(page).click();
  const payment = page.locator('.fixed', { has: paymentTitle(page) });
  await payment.waitFor();
  const portrait = page.viewportSize().height > 700;
  if (portrait) {
    const change = await payment.getByText(/^เงินทอน/).boundingBox();
    const confirm = await payment.getByRole('button', { name: /ยืนยันการชำระเงิน/ }).boundingBox();
    check(`${label}: cash received and change show without scrolling`, change.y + change.height <= confirm.y, JSON.stringify({ change, confirm }));
  }
  for (const method of [/^เงินสด/, /^พร้อมเพย์/, /^โอนเงิน/, /^บัตรเครดิต/, /^แบ่งชำระ/]) {
    const button = payment.getByRole('button', { name: method });
    await button.click();
    const { width, height } = await button.boundingBox();
    check(`${label}: ${method.source.slice(1)} button is easy to tap`, width >= 80 && height >= 44, `${width}x${height}`);
    const wide = await overflowing(payment);
    check(`${label}: ${method.source.slice(1)} fits the window`, wide.length === 0, wide.join(', '));
    for (const name of [/ยืนยันการชำระเงิน/, /^ยกเลิก/]) {
      check(`${label}: ${method.source.slice(1)} keeps ${name.source} on screen`, await isReachable(payment.getByRole('button', { name })));
    }
  }
  await payment.getByRole('button', { name: /^เงินสด/ }).click();
  await shot(page, label);
}

async function checkWeightPicker(page, label) {
  await card(page, 'CNB-001').click();
  const add = page.getByRole('button', { name: /^เพิ่มลงตะกร้า/ });
  await add.waitFor();
  check(`${label}: the add button is on screen`, await isReachable(add));
  await page.locator('.fixed input[type="number"]').fill('2');
  check(`${label}: the weight can be typed with the add button on screen`, await isReachable(add));
  await shot(page, label);
}

/** Pictures do not load in this case. */
async function checkAvatars(page, label) {
  const broken = () => page.locator('img').evaluateAll((images) => images.filter((i) => i.src.includes('unsplash') && i.complete && !i.naturalWidth && i.getClientRects().length).length);
  await page.getByRole('button', { name: /^เมนูผู้ใช้/ }).click();
  await settle(page);
  await shot(page, label);
  check(`${label}: header shows no broken picture`, (await broken()) === 0, `${await broken()}`);
  await page.getByRole('button', { name: /^เมนูผู้ใช้/ }).click();
  await openTab(page, /ผู้ใช้งาน|จัดการผู้ใช้|พนักงาน/);
  await page.locator('main table').waitFor();
  await settle(page);
  check(`${label}: user list shows no broken picture`, (await broken()) === 0, `${await broken()}`);
}

/** Removing by keyboard must leave the focus somewhere useful, not on the page body. */
async function checkRemoveFocus(page, label) {
  const mobile = await cartBar(page).isVisible();
  for (const code of ['FOD-001', 'FOD-003', 'FOD-004']) await card(page, code).click();
  if (mobile) { await cartBar(page).click(); await settle(page); }
  const removes = cartPanel(page).getByRole('button', { name: /^ลบ / });
  const names = await removes.evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')));
  const focused = () => page.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.placeholder || document.activeElement.tagName);
  await removes.nth(1).press('Enter');
  check(`${label}: removing an item focuses the next one`, (await focused()) === names[2], await focused());
  await removes.nth(1).press('Enter');
  check(`${label}: removing the last item focuses the one before`, (await focused()) === names[0], await focused());
  await cartPanel(page).getByRole('button', { name: /^ลดจำนวน/ }).press('Enter');
  const empty = mobile ? 'ปิดตะกร้า' : 'สแกน Barcode';
  check(`${label}: emptying the cart with - focuses ${empty}`, (await focused()).includes(empty), await focused());
  if (mobile) await page.keyboard.press('Escape');
  await card(page, 'FOD-001').click();
  if (mobile) { await cartBar(page).click(); await settle(page); }
  await cartPanel(page).getByRole('button', { name: 'ล้างตะกร้า' }).press('Enter');
  check(`${label}: clearing the cart focuses ${empty}`, (await focused()).includes(empty), await focused());
}

const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`THAI_MULTI_POS_2026_${k}`)), key);

async function enterPin(page, pin) {
  for (const digit of pin) await page.getByRole('button', { name: digit, exact: true }).click();
  await page.getByRole('button', { name: 'ยืนยันอนุมัติ' }).click();
}

/** A cashier cannot become another user, or reset the data, without a password or a manager's PIN. */
async function checkAccess(page, label) {
  const openMenu = () => page.getByRole('button', { name: /^เมนูผู้ใช้/ }).click();
  const menu = page.getByTestId('user-menu');
  const approve = page.getByRole('button', { name: 'ยืนยันอนุมัติ' });
  let asked = 0;
  page.on('dialog', (dialog) => { asked++; dialog.dismiss(); });

  await openMenu();
  await menu.getByRole('button', { name: 'รีเซ็ตข้อมูลสาธิต' }).click();
  check(`${label}: reset asks for a manager PIN first`, (await approve.isVisible()) && asked === 0);
  await enterPin(page, accounts.cashier.pin);
  check(`${label}: a cashier's PIN is refused`, (await approve.isVisible()) && asked === 0);
  await enterPin(page, accounts.manager.pin);
  await page.waitForTimeout(200);
  check(`${label}: a manager's PIN leads to the confirmation`, asked === 1, `${asked} dialogs`);
  await openMenu();
  await menu.getByRole('button', { name: 'รีเซ็ตข้อมูลสาธิต' }).click();
  check(`${label}: the PIN is not remembered`, await approve.isDisabled());
  await page.getByRole('button', { name: 'ยกเลิก', exact: true }).click();

  await openMenu();
  await menu.locator('button[aria-pressed="true"]').click();
  check(`${label}: picking yourself stays signed in`, await page.locator('header').isVisible());
  await openMenu();
  await menu.locator('button[aria-pressed="false"]', { hasText: 'admin' }).first().click();
  check(`${label}: picking another user goes to the login screen`,
    (await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).isVisible()) && !(await page.locator('header').isVisible()));
}

/** A refund puts the stock and the cannabis lot back. */
async function checkRefund(page, label) {
  const stock = async () => {
    await page.waitForTimeout(300);
    const [products, lots] = [await saved(page, 'products'), await saved(page, 'cannabis_lots')];
    const cannabis = products.find((p) => p.code === 'CNB-001');
    return [products.find((p) => p.code === 'FOD-001').stockQuantity, cannabis.stockQuantity,
      ...lots.filter((l) => l.productId === cannabis.id).map((l) => l.remainingWeightGrams)];
  };
  const before = await stock();
  await card(page, 'FOD-001').click();
  await card(page, 'CNB-001').click();
  await page.getByRole('button', { name: /^เพิ่มลงตะกร้า/ }).click();
  await checkCashSale(page, label);
  await page.getByRole('button', { name: 'ปิดหน้าต่าง' }).click();
  const sold = await stock();
  check(`${label}: the sale takes product and lot stock`, before.length === 3 && sold.every((v, i) => Math.abs(before[i] - v - 1) < 0.001), `${before} -> ${sold}`);
  await moreButton(page).click();
  await page.getByTestId('more-menu').getByRole('button', { name: 'ประวัติบิล/คืนสินค้า' }).click();
  await page.getByRole('button', { name: 'คืนสินค้า', exact: true }).first().click();
  await page.getByRole('button', { name: /^ยืนยันการคืนเงิน/ }).click();
  const after = await stock();
  check(`${label}: the refund puts both back`, after.every((v, i) => Math.abs(before[i] - v) < 0.001), `${before} -> ${after}`);
}

async function checkDesktopHeaderFocus(page, label) {
  await page.getByRole('button', { name: /^เมนูผู้ใช้/ }).click();
  await page.keyboard.press('Alt+c');
  check(`${label}: Alt+C does not focus the member select behind the user menu`, !(await isFocused(cartPanel(page).locator('select'))));
}

/** Prints the open receipt: every part exactly once, no page without content. */
async function checkReceiptPages(page, label, items, papers = PAPERS) {
  const codes = Array.from({ length: items }, (_, i) => String(i + 1).padStart(2, '0'));
  const once = {
    'net total': new RegExp(`ยอดรวมสุทธิ: +฿${items * 10}\\b`, 'g'),
    change: new RegExp(`เงินทอน: +฿${(2000 - items * 10).toLocaleString()}\\b`, 'g'),
    'cash received': /รับเงินมา: +฿2,000\b/g,
    'footer note': /ขอบคุณที่อุดหนุน/g,
    'order number': /ORD-\d+-\d+/g,
  };
  for (const code of codes) once[`item ${code}`] = new RegExp(`ITEM-${code}\\b`, 'g');
  for (const [paper, options] of papers) {
    const pages = await printedPages(page, `${label}-${paper}`, options);
    const text = pages.join('\n');
    const wrong = Object.entries(once)
      .map(([name, pattern]) => [name, (text.match(pattern) || []).length])
      .filter(([, count]) => count !== 1)
      .map(([name, count]) => `${name} x${count}`);
    check(`${label}: ${paper} prints every item, total, change and footer once`, wrong.length === 0, `${pages.length} pages; ${wrong.slice(0, 6).join(', ')}`);
    check(`${label}: ${paper} has no empty page`, pages.every((p) => p.trim()) && (items > 6 || pages.length === 1), `${pages.length} pages`);
    if (pages.length > 1) {
      const gap = renderedPage(`${label}-${paper}`, 2).top;
      check(`${label}: ${paper} page 2 keeps a top gap`, gap >= TOP_GAP, `${gap}pt`);
    }
    const split = codes.filter((code) => text.includes(`LOT-${code}`) && !pages.some((p) => p.includes(`ITEM-${code}`) && p.includes(`LOT-${code}`)));
    check(`${label}: ${paper} splits no item across pages`, split.length === 0, split.join(', '));
  }
}

async function checkLongReceipt(page, label, items, dark) {
  await checkCashSale(page, label);
  await checkReceiptPages(page, label, items);
  if (dark) await checkDarkPrint(page, label);
  await page.getByRole('button', { name: 'ใบกำกับภาษีเต็มรูปแบบ' }).click();
  await checkReceiptPages(page, `${label}-full-tax`, items);
  if (dark) await checkDarkPrint(page, `${label}-full-tax`);
  await page.getByRole('button', { name: 'ปิดหน้าต่าง' }).click();

  await moreButton(page).click();
  await page.getByTestId('more-menu').getByRole('button', { name: 'ประวัติบิล/คืนสินค้า' }).click();
  await page.getByTitle(/พิมพ์ซ้ำ/).first().click();
  await receiptTitle(page).waitFor();
  await checkReceiptPages(page, `${label}-reprint`, items, PAPERS.slice(0, 1));
  if (dark) await checkDarkPrint(page, `${label}-reprint`);
}

/** "รับเงินมา" is shown for a cash-only sale, not for other methods or a split one. */
async function checkCashReceived(page, label) {
  const sales = [
    ['exact cash', /^เงินสด/, '฿85'],
    ['PromptPay', /^พร้อมเพย์/, null],
    ['transfer', /^โอนเงิน/, null],
    ['card', /^บัตรเครดิต/, null],
    ['split', /^แบ่งชำระ/, null],
  ];
  for (const [name, method, received] of sales) {
    await card(page, 'FOD-001').click();
    await checkoutButton(page).click();
    await settle(page);
    await page.locator('.fixed', { has: paymentTitle(page) }).getByRole('button', { name: method }).click();
    await page.getByRole('button', { name: /ยืนยันการชำระเงิน/ }).click();
    const receipt = page.locator('.printable-receipt');
    await receipt.waitFor();
    for (const type of ['ใบเสร็จรับเงินอย่างย่อ', 'ใบกำกับภาษีเต็มรูปแบบ']) {
      await page.getByRole('button', { name: type }).click();
      const line = (await receipt.innerText()).match(/รับเงินมา:\s*(\S+)/);
      check(`${label}: ${name}, ${type}: ${received ? `cash received ${received}` : 'no cash received line'}`,
        (line ? line[1] : null) === received, `got ${line && line[1]}`);
    }
    await page.getByRole('button', { name: 'ปิดหน้าต่าง' }).click();
  }
}

/** The member and prescription number belong to one bill: kept when payment is cancelled, saved with the sale, then cleared. */
async function checkBuyerCleared(page, label) {
  const member = page.getByRole('combobox', { name: 'เลือกลูกค้า / สมาชิก' });
  const prescription = page.getByRole('textbox', { name: /^เลขที่ใบสั่งจ่ายสมุนไพร/ });
  const addCannabis = async () => {
    await card(page, 'CNB-001').click();
    await page.getByRole('button', { name: /^เพิ่มลงตะกร้า/ }).click();
  };
  const sell = async () => {
    await checkoutButton(page).click();
    await page.getByRole('button', { name: /ยืนยันการชำระเงิน/ }).click();
    const orderNo = (await page.locator('.printable-receipt').innerText()).match(/ORD-[\d-]+/)[0];
    await page.getByRole('button', { name: 'ปิดหน้าต่าง' }).click();
    return page.evaluate((no) => Object.values(localStorage)
      .flatMap((value) => { try { return JSON.parse(value); } catch { return []; } })
      .find((entry) => entry && entry.orderNo === no && entry.paymentMethods), orderNo);
  };

  await addCannabis();
  await member.selectOption({ index: 1 });
  const memberId = await member.inputValue();
  await prescription.fill('RX-001');
  await checkoutButton(page).click();
  await paymentTitle(page).waitFor();
  await settle(page);
  await page.keyboard.press('Escape');
  await paymentTitle(page).waitFor({ state: 'detached' });
  check(`${label}: cancelling payment keeps the member and prescription number`,
    (await member.inputValue()) === memberId && (await prescription.inputValue()) === 'RX-001');

  const first = await sell();
  check(`${label}: the sale is saved with its member and prescription number`,
    memberId !== '' && first?.customerId === memberId && first?.prescriptionRef === 'RX-001', JSON.stringify(first));
  check(`${label}: the member is cleared after the sale`, (await member.inputValue()) === '');
  await addCannabis();
  check(`${label}: the prescription number is cleared after the sale`, (await prescription.inputValue()) === '');
  const second = await sell();
  check(`${label}: the next sale has no member or prescription number`,
    Boolean(second) && !second.customerId && !second.prescriptionRef, JSON.stringify(second));
}

async function checkPrint(page, label) {
  await fillCart(page);
  if (await cartBar(page).isVisible()) await cartBar(page).click();
  await settle(page);
  const total = (await netTotal(page)).trim();
  await checkCashSale(page, label);
  const orderNo = (await page.locator('.printable-receipt').innerText()).match(/ORD-\d+-\d+/)[0];
  for (const [paper, options] of [['80mm', { width: '80mm', height: '200mm' }], ['A4', { format: 'A4' }]]) {
    const pages = await printedPages(page, `${label}-${paper}`, options);
    const text = pages.join('');
    const copies = text.split(orderNo).length - 1;
    check(`${label}: ${paper} print is one receipt on one page`, pages.length === 1 && copies === 1, `${pages.length} pages, ${copies} receipts`);
    const missing = ['KT-20260810-001', 'RAW', 'KD Koh Tao', total.slice(1), '2,000', '1,375'].filter((t) => !text.includes(t));
    check(`${label}: ${paper} print has the items, total and change`, missing.length === 0, `missing ${missing.join(', ')}`);
  }
}

/** A window opened from the header covers the page, so Alt+C must not open the sheet under it. */
async function checkHeaderWindows(page, label) {
  const header = page.locator('header');
  const userButton = page.getByRole('button', { name: /^เมนูผู้ใช้/ });
  const windows = [
    ['info window', () => header.getByRole('button', { name: /ข้อมูล/ }).click(), () => page.getByRole('button', { name: 'รับทราบและเข้าใจ' }).click()],
    ['user menu', () => userButton.click(), () => userButton.click()],
    ['theme window', async () => {
      await userButton.click();
      await page.getByTestId('user-menu').getByRole('button', { name: /เปลี่ยนธีม/ }).click();
    }, () => page.locator('header .fixed button').first().click()],
  ];
  for (const [name, open, close] of windows) {
    await open();
    await page.keyboard.press('Alt+c');
    await settle(page);
    const opened = await cartPanel(page).isVisible();
    check(`${label}: Alt+C does not open the sheet under the ${name}`, !opened);
    if (opened) await page.keyboard.press('Escape');
    await close();
  }
  await page.keyboard.press('Alt+c');
  check(`${label}: Alt+C opens the sheet once they are closed`, await cartPanel(page).isVisible());
  await page.keyboard.press('F3');
  await settle(page);
  const boxes = {
    toast: await page.getByTestId('shortcut-toast').boundingBox(),
    barcode: await page.getByPlaceholder(/สแกน Barcode/).boundingBox(),
    bar: await cartBar(page).boundingBox(),
  };
  const { toast, barcode, bar } = boxes;
  check(`${label}: shortcut toast sits between the barcode box and the cart bar`,
    toast.y >= barcode.y + barcode.height && toast.y + toast.height <= bar.y, JSON.stringify(boxes));
  await shot(page, `${label}-toast`);
}

async function checkCashier(page, label) {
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
      add(`${label}-cashier`, { viewport, dark, username: 'cashier' }, checkCashier);
      add(label, { viewport, dark, pictures: true }, size === 'desktop' ? checkDesktopCart : checkMobileCart);
      if (!dark && size === 'desktop') add(`${label}-controls`, { viewport }, checkCartControls);
      if (size === 'mobile') add(`${label}-layers`, { viewport, dark, pictures: true }, checkSheetLayers);
    }

    add(`${size}-print`, { viewport, manyProducts: true }, checkPrint);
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
  for (const items of [6, 16, 30]) {
    add(`receipt-${items}`, { viewport: VIEWPORTS.desktop, cartItems: items, dark: items === 16 }, (page, label) => checkLongReceipt(page, label, items, items === 16));
  }
  add('cash-received', { viewport: VIEWPORTS.desktop }, checkCashReceived);
  add('buyer-cleared', { viewport: VIEWPORTS.desktop }, checkBuyerCleared);
  add('daily-slip', { viewport: VIEWPORTS.desktop, cartItems: 6 }, checkDailySlip);
  add('daily-slip-dark', { viewport: VIEWPORTS.desktop, cartItems: 6, dark: true }, async (page, label) => {
    await checkDailySlip(page, label);
    await checkDarkPrint(page, label);
  });
  add('other-prints', { viewport: VIEWPORTS.desktop, dark: true }, checkOtherPrints);
  add('nothing-to-print', { viewport: VIEWPORTS.desktop }, checkNothingToPrint);
  add('print-button', { viewport: VIEWPORTS.desktop }, checkPrintButton);
  for (const [name, viewport] of [['mobile', VIEWPORTS.mobile], ['small', { width: 360, height: 640 }], ['landscape', { width: 844, height: 390 }]]) {
    add(`payment-${name}`, { viewport }, checkPaymentWindow);
    add(`weight-${name}`, { viewport }, checkWeightPicker);
  }
  add('access', { viewport: VIEWPORTS.desktop, username: 'cashier' }, checkAccess);
  add('refund', { viewport: VIEWPORTS.desktop }, checkRefund);
  add('avatars', { viewport: VIEWPORTS.desktop }, checkAvatars);
  add('remove-focus-desktop', { viewport: VIEWPORTS.desktop }, checkRemoveFocus);
  add('remove-focus-mobile', { viewport: VIEWPORTS.mobile }, checkRemoveFocus);
  add('header-focus-desktop', { viewport: VIEWPORTS.desktop }, checkDesktopHeaderFocus);
  add('mobile-header', { viewport: VIEWPORTS.mobile }, checkHeaderWindows);
  add('tablet-header', { viewport: { width: 768, height: 1024 } }, checkHeaderWindows);
  return cases;
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  try {
    await runCases(listCases(browser).filter(({ name }) => new RegExp(only).test(name)));
  } finally {
    await browser.close();
  }
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
