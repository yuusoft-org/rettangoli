// Run after bun run build:dev: node spec/control-font.browser.mjs.
// The browser gives native controls its own font, and the reset in base.css
// can't reach into a shadow root. Every control that shows text must use the
// font of the page instead. Add new controls that show text to `controls`.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";

const script = await readFile("vt/static/public/main.js", "utf8");
const css =
  (await readFile("vt/static/public/base.css", "utf8")) +
  (await readFile("vt/static/public/theme-rtgl-mono.css", "utf8"));

const pageFont = "Georgia";
const controls = [
  "<rtgl-button>Save changes</rtgl-button>",
  '<rtgl-button s="sm">Save changes</rtgl-button>',
  '<rtgl-button s="lg">Save changes</rtgl-button>',
  "<rtgl-button disabled>Save changes</rtgl-button>",
  '<rtgl-button href="#page">Save changes</rtgl-button>',
  '<rtgl-input value="Text"></rtgl-input>',
  '<rtgl-input s="sm" value="Text"></rtgl-input>',
  '<rtgl-input placeholder="Placeholder"></rtgl-input>',
  '<rtgl-input-number value="12"></rtgl-input-number>',
  '<rtgl-input-number s="sm" value="12"></rtgl-input-number>',
  '<rtgl-input-date value="2026-01-31"></rtgl-input-date>',
  '<rtgl-input-time value="10:30"></rtgl-input-time>',
  '<rtgl-input-datetime value="2026-01-31T10:30"></rtgl-input-datetime>',
  '<rtgl-input-duration value="90000"></rtgl-input-duration>',
  '<rtgl-textarea value="Text"></rtgl-textarea>',
];

const fontProperties = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
];

// The font and width of the native control inside each host.
const readControls = (page, selector) =>
  page.evaluate(
    ({ selector, fontProperties }) =>
      [...document.querySelectorAll(selector)].map((host) => {
        const control = host.shadowRoot.querySelector(
          "button, a, input, select, textarea",
        );
        const style = getComputedStyle(control);
        return {
          tag: control.localName,
          width: control.getBoundingClientRect().width,
          font: Object.fromEntries(
            fontProperties.map((name) => [name, style[name]]),
          ),
        };
      }),
    { selector, fontProperties },
  );

await mkdir(".artifacts/control-font", { recursive: true });
for (const [engineName, engine] of Object.entries({ chromium, webkit })) {
  const browser = await engine.launch({ headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 500, height: 800 },
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setContent(
      `<body class="light">${controls
        .map((markup) => `<div class="control">${markup}</div>`)
        .join("")}<rtgl-color-picker value="#336699"></rtgl-color-picker></body>`,
    );
    await page.addStyleTag({
      content: `${css} body { font-family: ${pageFont}; }`,
    });
    await page.addScriptTag({ content: script });
    await page.screenshot({
      path: `.artifacts/control-font/${engineName}.png`,
    });

    const read = await readControls(page, ".control > *");
    assert.equal(read.length, controls.length);
    assert.deepEqual(
      read
        .map(({ font }, index) => `${controls[index]}: ${font.fontFamily}`)
        .filter((line) => !line.endsWith(`: ${pageFont}`)),
      [],
      `${engineName}: controls that don't use the page font`,
    );

    const [button] = await readControls(page, "rtgl-button:not([href], [s])");
    const [link] = await readControls(page, "rtgl-button[href]");
    assert.deepEqual([button.tag, link.tag], ["button", "a"]);
    assert.deepEqual(link.font, button.font, `${engineName}: link button font`);
    assert.ok(
      Math.abs(link.width - button.width) < 0.1,
      `${engineName}: link button is as wide as a plain one`,
    );

    // The colour picker's hex field is monospace on purpose.
    await page.locator("rtgl-color-picker").locator("button").click();
    const hexFont = await page
      .locator("rtgl-color-picker")
      .locator(".hexfield input")
      .evaluate((input) => getComputedStyle(input).fontFamily);
    assert.match(hexFont, /monospace/, `${engineName}: hex field font`);

    assert.deepEqual(errors, []);
    console.log(
      `${engineName}: ${controls.length} controls use the page font, and a link button matches a plain one`,
    );
  } finally {
    await browser.close();
  }
}
