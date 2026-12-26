// Run after bun run build:dev: node spec/toast-live-region.browser.mjs.
// Toasts are announced through live regions. Screen readers read text that is
// added to a region that is already there, so this checks that both regions
// exist before the first toast, that each toast's text is added once and never
// changed or added again, and how each browser exposes the regions. It also
// checks that the empty regions change nothing on the page. No screen reader
// is involved.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createAccessibilityReader } from "./support/accessibilityTree.mjs";
import {
  collectPageErrors,
  forEachEngine,
  newThemedPage,
  uiDir,
} from "./support/browserHarness.mjs";

const script = await readFile(
  path.join(uiDir, "vt/static/public/main.js"),
  "utf8",
);

const inGlobalUi = (selector) =>
  `document.querySelector("rtgl-global-ui").shadowRoot.querySelector("${selector}")`;
const regions = [".toast-layer-top", ".toast-layer-bottom"];

await forEachEngine(async ({ name: engineName, browser }) => {
  const page = await newThemedPage(browser);
  const errors = collectPageErrors(page);
  await page.evaluate(() => {
    document.body.innerHTML = `
      <button id="top" style="position: fixed; inset: 0 0 auto">Top</button>
      <button id="bottom" style="position: fixed; inset: auto 0 0">Bottom</button>`;
  });
  await page.addScriptTag({ content: script });
  const read = await createAccessibilityReader(page, engineName);

  const pageSize = () =>
    page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return { scrollWidth, scrollHeight };
    });
  const withoutGlobalUi = {
    size: await pageSize(),
    image: await page.screenshot(),
  };
  await page.evaluate(() => {
    document.body.append(document.createElement("rtgl-global-ui"));
  });
  await page.waitForFunction(
    () =>
      document.querySelector("rtgl-global-ui").transformedHandlers
        ?.handleShowToast,
  );

  // Before the first toast: both regions are there, and nothing else changed.
  for (const region of regions) {
    assert.equal(
      await page.locator(`rtgl-global-ui ${region}`).count(),
      1,
      `${engineName}: ${region} exists before the first toast`,
    );
    const node = await read(inGlobalUi(region));
    assert.equal(node.ignored, false, `${engineName}: ${region} is exposed`);
    assert.equal(node.live, "polite", `${engineName}: ${region} is polite`);
    assert.equal(
      node.atomic,
      false,
      `${engineName}: ${region} reads only the toast that was added`,
    );
  }
  assert.deepEqual(await pageSize(), withoutGlobalUi.size);
  assert.ok(
    withoutGlobalUi.image.equals(await page.screenshot()),
    `${engineName}: an idle page looks the same`,
  );
  // These buttons lie under the empty regions.
  for (const id of ["top", "bottom"]) {
    await page.locator(`#${id}`).click({ timeout: 2000 });
  }

  await page.evaluate((selectors) => {
    const globalUi = document.querySelector("rtgl-global-ui");
    window.regions = selectors.map((selector) =>
      globalUi.shadowRoot.querySelector(selector),
    );
    window.added = [];
    window.changed = [];
    const regionOf = (node) =>
      window.regions.findIndex((region) => region.contains(node));
    new MutationObserver((records) => {
      for (const { type, target, addedNodes } of records) {
        if (type === "characterData") {
          window.changed.push(target.data);
          continue;
        }
        for (const node of addedNodes) {
          if (node.textContent && regionOf(target) !== -1) {
            window.added.push([selectors[regionOf(target)], node.textContent]);
          }
        }
      }
    }).observe(globalUi.shadowRoot, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    window.showToast = (options) =>
      globalUi.transformedHandlers.handleShowToast(options);
  }, regions);

  // Two equal messages in a row, both positions, and a toast that arrives
  // while an earlier one is leaving.
  await page.evaluate(() => {
    window.showToast({ message: "Saved" });
    window.showToast({ message: "Saved" });
  });
  await page.waitForTimeout(400);
  await page.evaluate(() =>
    window.showToast({ message: "Moved", position: "bottom" }),
  );
  await page.waitForTimeout(400);
  await page.evaluate(() => window.showToast({ message: "Copied" }));

  // WebKit exposes the text on macOS and the element around it on Linux.
  const message = inGlobalUi(".toast-message");
  const exposed = [await read(message), await read(`${message}.firstChild`)];
  assert.ok(
    exposed.some(({ ignored }) => !ignored),
    `${engineName}: toast is exposed`,
  );

  // Checked on every frame, since a toast takes only 180ms to leave.
  await page.waitForFunction(() => {
    if (!window.regions[0].querySelector(".toast-card-exiting")) return false;
    window.showToast({ message: "Renamed" });
    return true;
  });
  await page.waitForFunction(() =>
    window.regions.every((region) => region.childElementCount === 0),
  );

  const [top, bottom] = regions;
  assert.deepEqual(
    await page.evaluate(() => window.added),
    [
      [top, "Saved"],
      [top, "Saved"],
      [bottom, "Moved"],
      [top, "Copied"],
      [top, "Renamed"],
    ],
    `${engineName}: each toast's text is added to one region, once`,
  );
  assert.deepEqual(
    await page.evaluate(() => window.changed),
    [],
    `${engineName}: no toast's text changes`,
  );
  assert.ok(
    await page.evaluate(() =>
      window.regions.every((region) => region.isConnected),
    ),
    `${engineName}: the regions stay when their last toast leaves`,
  );

  assert.deepEqual(errors, []);
  console.log(
    `${engineName}: both toast regions exist from the start, and each toast is added to one of them once`,
  );
});
