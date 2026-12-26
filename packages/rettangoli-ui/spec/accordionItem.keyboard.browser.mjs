// Run after bun run build:dev: node spec/accordionItem.keyboard.browser.mjs.
// The accordion header is a disclosure button: Tab reaches it, Enter and Space
// toggle it once per press without scrolling the page, and it exposes its name
// and state. Closed content can't be reached by keyboard, script focus or
// assistive technology. Clicking and the open/close animation work as before.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  collectPageErrors,
  forEachEngine,
  newThemedPage,
} from "./support/browserHarness.mjs";

const script = await readFile("vt/static/public/main.js", "utf8");

// Inputs, because WebKit on macOS leaves buttons out of the tab order.
const HTML = `
  <input id="before" aria-label="Before">
  <rtgl-accordion-item id="outer" w="400" label="Shipping" content="Sent within a day.">
    <div slot="content">
      <input id="inside" aria-label="Inside">
      <rtgl-accordion-item id="nested" label="Returns">
        <input id="deep" slot="content" aria-label="Deep">
      </rtgl-accordion-item>
    </div>
  </rtgl-accordion-item>
  <input id="after" aria-label="After">
  <div style="height: 2000px"></div>`;

const openPage = async (browser, options) => {
  const page = await newThemedPage(browser, options);
  const errors = collectPageErrors(page);
  await page.addScriptTag({ content: script });
  await page.evaluate((html) => {
    document.body.insertAdjacentHTML("beforeend", html);
  }, HTML);
  await page.waitForFunction(
    () =>
      document.getElementById("nested").shadowRoot?.querySelector("#header"),
  );

  return {
    page,
    errors,
    press: (key) => page.keyboard.press(key),
    // The focused element's id. A header is reported as "<accordion>/header".
    focused: () =>
      page.evaluate(() => {
        const active = document.activeElement;
        const inner = active.shadowRoot?.activeElement;
        return inner ? `${active.id}/${inner.id}` : active.id;
      }),
    read: (id = "outer") =>
      page.evaluate((id) => {
        const root = document.getElementById(id).shadowRoot;
        const header = root.querySelector("#header");
        const style = getComputedStyle(header);
        const content = root.querySelector(".content-wrapper");
        return {
          expanded: header.getAttribute("aria-expanded"),
          controlsContent:
            root.getElementById(header.getAttribute("aria-controls")) === content,
          open: content.classList.contains("open"),
          ring: style.boxShadow.includes("inset"),
          outline: style.outlineStyle,
        };
      }, id),
    // The open/close animation, stopped halfway: the content's height then,
    // and at the end.
    halfway: () =>
      page.evaluate(async () => {
        const content = document
          .getElementById("outer")
          .shadowRoot.querySelector(".content-wrapper");
        const animations = content.getAnimations();
        animations.forEach((animation) => {
          animation.pause();
          animation.currentTime = 100;
        });
        const middle = content.getBoundingClientRect().height;
        animations.forEach((animation) => animation.finish());
        await new Promise((resolve) => requestAnimationFrame(resolve));
        return {
          properties: animations.map(({ transitionProperty }) => transitionProperty),
          middle,
          end: content.getBoundingClientRect().height,
        };
      }),
  };
};

await forEachEngine(async ({ name, browser }) => {
  const label = (text) => `${name}: ${text}`;
  const t = await openPage(browser);
  const { page, press, focused, read, halfway } = t;

  // Closed: Tab stops at the header and skips the content.
  await page.focus("#before");
  await press("Tab");
  assert.equal(await focused(), "outer/header", label("Tab reaches the header"));
  assert.deepEqual(
    await read(),
    { expanded: "false", controlsContent: true, open: false, ring: true, outline: "none" },
    label("closed header"),
  );
  assert.equal(
    await page.getByRole("button", { name: "Shipping", exact: true, expanded: false }).count(),
    1,
    label("the header is a button named by its label"),
  );
  await press("Tab");
  assert.equal(await focused(), "after", label("Tab skips closed content"));
  await press("Shift+Tab");
  assert.equal(await focused(), "outer/header", label("Shift+Tab skips closed content"));
  await page.evaluate(() => document.getElementById("inside").focus());
  assert.equal(await focused(), "outer/header", label("script can't focus closed content"));

  // The names Chromium exposes to assistive technology.
  const exposedNames = async () => {
    const session = await page.context().newCDPSession(page);
    const { nodes } = await session.send("Accessibility.getFullAXTree");
    await session.detach();
    return nodes.filter(({ ignored }) => !ignored).map((node) => node.name?.value);
  };
  if (name === "chromium") {
    const names = await exposedNames();
    assert.ok(names.includes("Shipping"));
    for (const hidden of ["Sent within a day.", "Inside", "Returns"]) {
      assert.ok(!names.includes(hidden), label(`"${hidden}" is not exposed while closed`));
    }
  }

  // Enter opens, with the animation, and the content joins the tab order. The
  // nested accordion stays closed.
  await press("Enter");
  const opening = await halfway();
  assert.deepEqual(opening.properties, ["grid-template-rows"], label("opening animates"));
  assert.ok(opening.middle > 0 && opening.middle < opening.end, label("opening grows"));
  assert.equal((await read()).expanded, "true", label("Enter opens"));
  assert.equal((await read()).open, true);
  assert.equal(await focused(), "outer/header", label("focus stays on the header"));
  if (name === "chromium") {
    const names = await exposedNames();
    for (const shown of ["Sent within a day.", "Inside", "Returns"]) {
      assert.ok(names.includes(shown), label(`"${shown}" is exposed while open`));
    }
    assert.ok(!names.includes("Deep"), label("nested closed content is not exposed"));
  }
  for (const id of ["inside", "nested/header", "after"]) {
    await press("Tab");
    assert.equal(await focused(), id, label(`Tab moves to ${id}`));
  }

  // Closing the outer accordion also takes an open nested one out of reach.
  await press("Shift+Tab");
  await press("Space");
  assert.equal((await read("nested")).expanded, "true", label("Space opens the nested one"));
  await press("Shift+Tab");
  await press("Shift+Tab");
  assert.equal(await focused(), "outer/header");
  await press("Space");
  const closing = await halfway();
  assert.deepEqual(closing.properties, ["grid-template-rows"], label("closing animates"));
  assert.ok(closing.middle > 0 && closing.middle < opening.end, label("closing shrinks"));
  assert.equal(closing.end, 0, label("closed content takes no space"));
  assert.equal((await read()).expanded, "false", label("Space closes"));
  await press("Tab");
  assert.equal(await focused(), "after", label("Tab skips an open nested accordion"));

  // One toggle per press while a key is held, and Space never scrolls.
  await press("Shift+Tab");
  for (const [key, expanded] of [
    ["Enter", "true"],
    ["Space", "false"],
  ]) {
    for (let i = 0; i < 4; i += 1) await page.keyboard.down(key);
    await page.keyboard.up(key);
    assert.equal((await read()).expanded, expanded, label(`holding ${key} toggles once`));
  }
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.scrollY), 0, label("the page doesn't scroll"));

  // The pointer toggles as before and shows no ring.
  await page.evaluate(() => document.activeElement.blur());
  await page.getByText("Shipping").click();
  assert.deepEqual(
    await read(),
    { expanded: "true", controlsContent: true, open: true, ring: false, outline: "none" },
    label("a click opens without a focus ring"),
  );
  await page.getByText("Shipping").click();
  assert.equal((await read()).expanded, "false", label("a click closes"));
  assert.deepEqual(t.errors, [], label("no page errors"));
  await page.close();

  // Forced colors drop shadows: the ring is an outline there.
  const forced = await openPage(browser, { forcedColors: "active" });
  if (await forced.page.evaluate(() => matchMedia("(forced-colors: active)").matches)) {
    await forced.page.focus("#before");
    await forced.press("Tab");
    assert.equal((await forced.read()).outline, "solid", label("forced colors outline"));
  }
  await forced.page.close();

  console.log(`${name}: the accordion header is a keyboard disclosure button and closed content is out of reach`);
});
