// Run after bun run build:dev: node spec/dropdownMenu.links.browser.mjs.
// Menu rows that are links take keyboard focus like every other row: on open,
// with arrows, Home/End and typeahead, next to plain and disabled rows, and in
// a submenu in both directions. Enter and Space follow the link and emit one
// item-click, a held key chooses nothing, and modifier keys reach the link. Link
// rows keep the size and active background of plain rows, and forced colors,
// which drop backgrounds, outline the focused row.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { collectPageErrors, forEachEngine } from "./support/browserHarness.mjs";

const script = await readFile("vt/static/public/main.js", "utf8");
const css =
  (await readFile("vt/static/public/base.css", "utf8")) +
  (await readFile("vt/static/public/theme-rtgl-slate.css", "utf8"));

const ORIGIN = "http://menu.test";
const html = (dir) => `<!doctype html><html dir="${dir}"><head><style>${css}</style></head>
  <body class="light">
    <rtgl-dropdown-menu id="menu" x="420" y="20" place="b" w="260"></rtgl-dropdown-menu>
  </body></html>`;

const LINKS = [
  { label: "Alpha", href: "/alpha" },
  { label: "Beta", href: "/beta" },
  { label: "Gamma", href: "/gamma" },
];

const MIXED = [
  { label: "Go to", type: "section" },
  { id: "docs", label: "Docs", href: "/docs", icon: "link", shortcut: "D" },
  { id: "settings", label: "Settings", path: "/settings" },
  { id: "billing", label: "Billing", href: "/billing", disabled: true },
  { type: "separator" },
  { id: "help", label: "Help", href: "/help", newTab: true },
  { id: "signout", label: "Sign out" },
  {
    id: "more",
    label: "More",
    items: [
      { id: "terms", label: "Terms", href: "/terms" },
      { id: "copy", label: "Copy" },
      { id: "privacy", label: "Privacy", href: "/privacy" },
    ],
  },
];

const withoutHref = (items) =>
  items.map(({ href, newTab, ...item }) => ({
    ...item,
    ...(item.items ? { items: withoutHref(item.items) } : {}),
  }));

const openMenu = async (browser, items, { dir = "ltr", hash = false, ...options } = {}) => {
  const context = await browser.newContext({
    viewport: { width: 900, height: 600 },
    ...options,
  });
  await context.route(`${ORIGIN}/**`, (route) =>
    route.fulfill({ contentType: "text/html", body: html(dir) }),
  );
  const page = await context.newPage();
  const errors = collectPageErrors(page);
  await page.goto(`${ORIGIN}/start`);
  await page.addScriptTag({ content: script });
  const toHash = (list) =>
    list.map((item) => ({
      ...item,
      ...(item.href && hash ? { href: `#${item.href.slice(1)}` } : {}),
      ...(item.items ? { items: toHash(item.items) } : {}),
    }));
  await page.evaluate((items) => {
    const menu = document.getElementById("menu");
    window.menuEvents = [];
    menu.addEventListener("item-click", ({ detail }) => {
      const { index, indexPath, id, path, href, trigger } = detail;
      window.menuEvents.push({ index, indexPath, id, path, href, trigger });
    });
    menu.addEventListener("close", () => {
      window.menuEvents.push("close");
      menu.removeAttribute("open");
    });
    menu.items = items;
    menu.setAttribute("open", "");
  }, toHash(items));
  // The menu focuses its first row one frame after it is positioned.
  await page.waitForFunction(() =>
    document
      .getElementById("menu")
      .shadowRoot.querySelector("rtgl-popover")
      .hasAttribute("positioned"),
  );
  await settle(page);

  return {
    page,
    press: async (...keys) => {
      for (const key of keys) {
        await page.keyboard.press(key);
        await settle(page);
      }
    },
    focused: () =>
      page.evaluate(
        () => document.getElementById("menu").shadowRoot.activeElement?.id ?? null,
      ),
    events: () => page.evaluate(() => window.menuEvents.splice(0)),
    // Box and paint of every row, and of the view that draws its background.
    rows: () =>
      page.evaluate(() =>
        [
          ...document
            .getElementById("menu")
            .shadowRoot.querySelectorAll(".menu-item"),
        ].map((row) => {
          const surface = row.matches("a")
            ? row.querySelector(":scope > rtgl-view")
            : row;
          const box = (element) => {
            const { left, top, width, height } = element.getBoundingClientRect();
            return [left, top, width, height];
          };
          const rowStyle = getComputedStyle(row);
          const surfaceStyle = getComputedStyle(surface);
          return {
            id: row.id,
            box: box(row),
            surfaceBox: box(surface),
            background: surfaceStyle.backgroundColor,
            outline: rowStyle.outlineStyle,
            shadows: [rowStyle.boxShadow, surfaceStyle.boxShadow],
          };
        }),
      ),
    close: async () => {
      assert.deepEqual(errors, [], "no page errors");
      await context.close();
    },
  };
};

const settle = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
      ),
  );

await forEachEngine(async ({ name, browser }) => {
  const label = (text) => `${name}: ${text}`;

  // A menu of links only.
  let menu = await openMenu(browser, LINKS);
  assert.equal(await menu.focused(), "optionD0I0", label("opening focuses the first link"));
  for (const [key, row] of [
    ["ArrowDown", 1],
    ["ArrowDown", 2],
    ["ArrowDown", 0],
    ["ArrowUp", 2],
    ["Home", 0],
    ["End", 2],
    ["b", 1],
  ]) {
    await menu.press(key);
    assert.equal(await menu.focused(), `optionD0I${row}`, label(`${key} moves to link ${row}`));
  }
  await menu.press("Escape");
  assert.deepEqual(await menu.events(), ["close"], label("Escape on a link closes the menu"));
  await menu.close();

  // Links next to plain, path and disabled rows. The disabled row has an href.
  menu = await openMenu(browser, MIXED);
  const order = [1, 2, 3, 5, 6, 7];
  for (const row of [...order, 1]) {
    assert.equal(await menu.focused(), `optionD0I${row}`, label(`mixed menu reaches row ${row}`));
    await menu.press("ArrowDown");
  }
  await menu.press("b");
  assert.equal(await menu.focused(), "optionD0I3", label("typeahead finds a disabled row"));
  await menu.press("Enter", "Space");
  assert.deepEqual(await menu.events(), [], label("a disabled link row does nothing"));
  assert.equal(menu.page.url(), `${ORIGIN}/start`);
  await menu.press("Home");

  // Row layout and paint match the same menu without links.
  const plain = await openMenu(browser, withoutHref(MIXED));
  await plain.press("Home");
  const rows = await menu.rows();
  const plainRows = await plain.rows();
  assert.equal(rows.length, order.length);
  rows.forEach((row, index) => {
    assert.deepEqual(row.surfaceBox, plainRows[index].box, label(`${row.id} keeps its place and size`));
    assert.deepEqual(row.box, row.surfaceBox, label(`${row.id} fills its row`));
    assert.equal(row.background, plainRows[index].background, label(`${row.id} background`));
    assert.equal(row.outline, "none", label(`${row.id} has no focus border`));
    assert.deepEqual(row.shadows, ["none", "none"], label(`${row.id} has no focus ring`));
  });
  assert.notEqual(rows[0].background, rows[1].background, label("the active link row is highlighted"));
  await plain.close();

  // Pointing at a link moves focus to it, as for plain rows.
  await menu.page.mouse.move(...rows[1].box.slice(0, 2).map((edge) => edge + 10));
  await settle(menu.page);
  assert.equal(await menu.focused(), "optionD0I2", label("hover focuses a plain row"));
  await menu.page.mouse.move(...rows[0].box.slice(0, 2).map((edge) => edge + 10));
  await settle(menu.page);
  assert.equal(await menu.focused(), "optionD0I1", label("hover focuses a link row"));

  // A new-tab link opens its tab.
  await menu.press("End", "ArrowUp", "ArrowUp");
  assert.equal(await menu.focused(), "optionD0I5", label("arrows reach the new-tab link"));
  const [tab] = await Promise.all([
    menu.page.context().waitForEvent("page", { timeout: 5000 }),
    menu.page.keyboard.press("Enter"),
  ]);
  await tab.waitForURL(`${ORIGIN}/help`);
  assert.equal(menu.page.url(), `${ORIGIN}/start`, label("the menu's page stays"));
  assert.deepEqual((await menu.events()).map(({ id }) => id), ["help"]);
  await menu.close();

  // Links inside a submenu, in both directions.
  for (const [dir, openKey, closeKey] of [
    ["ltr", "ArrowRight", "ArrowLeft"],
    ["rtl", "ArrowLeft", "ArrowRight"],
  ]) {
    menu = await openMenu(browser, MIXED, { dir, hash: true });
    await menu.press("End", openKey);
    assert.equal(await menu.focused(), "optionD1I0", label(`${dir}: the submenu opens on its link`));
    await menu.press("ArrowDown", "ArrowDown");
    assert.equal(await menu.focused(), "optionD1I2", label(`${dir}: arrows reach a submenu link`));
    await menu.press(closeKey);
    assert.equal(await menu.focused(), "optionD0I7", label(`${dir}: focus returns to the trigger`));
    await menu.press(openKey, "End", "Enter");
    assert.equal(menu.page.url(), `${ORIGIN}/start#privacy`, label(`${dir}: Enter follows a submenu link`));
    assert.deepEqual(
      await menu.events(),
      [{ index: 2, indexPath: [7, 2], id: "privacy", path: undefined, href: "#privacy", trigger: "click" }],
      label(`${dir}: one item-click`),
    );
    await menu.close();
  }

  // Enter and Space follow a link and emit item-click once.
  for (const key of ["Enter", "Space"]) {
    menu = await openMenu(browser, LINKS, { hash: true });
    await menu.press("ArrowDown", key);
    assert.equal(menu.page.url(), `${ORIGIN}/start#beta`, label(`${key} follows the link`));
    assert.deepEqual(
      await menu.events(),
      [{ index: 1, indexPath: [1], id: undefined, path: undefined, href: "#beta", trigger: "click" }],
      label(`${key} emits one item-click`),
    );
    await menu.close();
  }

  // The same when the app closes the menu on item-click and the link leaves
  // the page.
  menu = await openMenu(browser, LINKS);
  await menu.page.evaluate(() => {
    const element = document.getElementById("menu");
    element.addEventListener("item-click", () => element.removeAttribute("open"));
  });
  await menu.page.keyboard.press("Enter");
  await menu.page.waitForURL(`${ORIGIN}/alpha`);
  await menu.close();

  // Holding the key that opens the menu does not choose the row that takes
  // focus, whether or not it is a link.
  for (const items of [LINKS, withoutHref(LINKS)]) {
    menu = await openMenu(browser, items);
    await menu.press("Escape");
    await menu.events();
    await menu.page.evaluate(() => {
      const opener = document.createElement("button");
      opener.addEventListener("click", () => {
        document.getElementById("menu").setAttribute("open", "");
      });
      document.body.append(opener);
      opener.focus();
    });
    await menu.page.keyboard.down("Enter");
    await menu.page.waitForFunction(
      () => document.getElementById("menu").shadowRoot.activeElement?.id === "optionD0I0",
    );
    for (let i = 0; i < 3; i += 1) await menu.page.keyboard.down("Enter");
    await menu.page.keyboard.up("Enter");
    await menu.page.waitForTimeout(100);
    assert.equal(menu.page.url(), `${ORIGIN}/start`, label("a held key follows no link"));
    assert.deepEqual(await menu.events(), [], label("a held key chooses nothing"));
    await menu.close();
  }

  // The link gets the modifier keys, with which browsers open a tab or window.
  // What they open differs per system, so this reads the click and stops it. It
  // listens while the event goes down, because the menu stops it going up.
  menu = await openMenu(browser, LINKS);
  await menu.page.evaluate(() => {
    const onClick = (event) => {
      window.shiftClick = event.shiftKey;
      event.preventDefault();
    };
    document.addEventListener("click", onClick, true);
  });
  await menu.press("Shift+Enter");
  assert.equal(
    await menu.page.evaluate(() => window.shiftClick),
    true,
    label("Shift+Enter reaches the link as a Shift click"),
  );
  assert.equal((await menu.events()).length, 1, label("Shift+Enter emits one item-click"));
  await menu.close();

  // An app's own focus ring puts no border on the rows.
  menu = await openMenu(browser, MIXED);
  await menu.page.evaluate(() => {
    document.documentElement.style.setProperty("--focus-ring-outline", "2px solid red");
  });
  assert.deepEqual(
    (await menu.rows()).map(({ outline }) => outline),
    order.map(() => "none"),
    label("no focus border when the app sets --focus-ring-outline"),
  );
  await menu.close();

  // Forced colors: the focused row has an outline, and only that row.
  menu = await openMenu(browser, MIXED, { forcedColors: "active" });
  if (await menu.page.evaluate(() => matchMedia("(forced-colors: active)").matches)) {
    for (const row of [0, 1]) {
      assert.deepEqual(
        (await menu.rows()).map(({ outline }) => outline),
        order.map((_, index) => (index === row ? "solid" : "none")),
        label(`forced colors outline row ${row}`),
      );
      await menu.press("ArrowDown");
    }
  }
  await menu.close();

  console.log(`${name}: menu links take keyboard focus, follow on Enter and Space, and keep the row layout`);
});
