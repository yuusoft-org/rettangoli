// Run after bun run build:dev: node spec/tooltip-line-breaks.browser.mjs.
// A tooltip's content shows its line breaks and blank lines, whether it comes
// from the attribute or the property, in every size and in right-to-left
// text. Content without line breaks lays out as before: one line, with
// repeated spaces collapsed. Markup in the content stays text.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";

const script = await readFile("vt/static/public/main.js", "utf8");
const css =
  (await readFile("vt/static/public/base.css", "utf8")) +
  (await readFile("vt/static/public/theme-rtgl-mono.css", "utf8"));

const content = "First line\nSecond line\n\nAfter a blank line <b>bold</b>";
// Spaces other than line breaks collapse, as before.
const spaced = "One  line   without breaks";
const rtlContent = "السطر الأول\nالسطر الثاني\n\nبعد سطر فارغ";
const attribute = (value) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;")
    .replaceAll("\n", "&#10;");

const html = `
  <rtgl-tooltip id="from-attribute" open x="220" y="40" place="bs"
    content="${attribute(content)}"></rtgl-tooltip>
  <rtgl-tooltip id="from-property" open x="680" y="40" place="bs"></rtgl-tooltip>
  <rtgl-tooltip id="one-line" open x="220" y="420" place="bs"
    content="${spaced}"></rtgl-tooltip>
  <rtgl-tooltip id="single-spaces" open x="220" y="600" place="bs"
    content="One line without breaks"></rtgl-tooltip>
  <div dir="rtl">
    <rtgl-tooltip id="right-to-left" open x="680" y="420" place="bs"
      content="${attribute(rtlContent)}"></rtgl-tooltip>
  </div>
`;

// The tooltip's text: its content, its white-space, its number of lines, and
// the top of each line that starts with one of `starts`.
const readText = (page, id, starts) =>
  page.evaluate(
    ({ id, starts }) => {
      const tooltip = document.getElementById(id);
      const text = tooltip.shadowRoot.querySelector("rtgl-text");
      const node = text.firstChild;
      const rangeOf = (start, end) => {
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, end);
        return range;
      };
      return {
        content: text.textContent,
        whiteSpace: getComputedStyle(text).whiteSpace,
        elements: text.querySelectorAll("*").length,
        lineCount: new Set(
          [...rangeOf(0, node.length).getClientRects()].map((rect) =>
            Math.round(rect.top),
          ),
        ).size,
        // A character inside each line's first word: WebKit places a range
        // at the very start of a line at the end of the line before.
        tops: starts.map((value) => {
          const start = node.textContent.indexOf(value) + 1;
          return rangeOf(start, start + 1).getBoundingClientRect().top;
        }),
      };
    },
    { id, starts },
  );

const waitForPositioned = (page, id) =>
  page.waitForFunction(
    (id) =>
      document
        .getElementById(id)
        .shadowRoot.querySelector("rtgl-popover")
        ?.hasAttribute("positioned"),
    id,
  );

// Three lines, the third after a blank line: each lower than the last, and
// the blank line as tall as a line.
const assertLines = (text, expected, label) => {
  assert.equal(text.content, expected, `${label}: content`);
  assert.equal(text.whiteSpace, "pre-line", `${label}: white-space`);
  assert.equal(text.elements, 0, `${label}: markup stays text`);
  const [first, second, third] = text.tops;
  const lineHeight = second - first;
  assert.ok(lineHeight > 0, `${label}: second line below the first`);
  assert.ok(
    Math.abs(third - second - 2 * lineHeight) < 1,
    `${label}: one blank line between the second and third lines`,
  );
};

await mkdir(".artifacts/tooltip-line-breaks", { recursive: true });
for (const [engineName, engine] of Object.entries({ chromium, webkit })) {
  const browser = await engine.launch({ headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 900, height: 700 },
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setContent(`<body class="light">${html}</body>`);
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: script });
    await page.evaluate((value) => {
      document.getElementById("from-property").content = value;
    }, content);
    for (const id of [
      "from-attribute",
      "from-property",
      "one-line",
      "single-spaces",
      "right-to-left",
    ]) {
      await waitForPositioned(page, id);
    }
    await page.screenshot({
      path: `.artifacts/tooltip-line-breaks/${engineName}.png`,
    });

    const starts = ["First", "Second", "After"];
    for (const id of ["from-attribute", "from-property"]) {
      for (const size of ["sm", "md", "lg"]) {
        await page.evaluate(
          ({ id, size }) =>
            document.getElementById(id).setAttribute("s", size),
          { id, size },
        );
        // Let the size change render.
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        assertLines(
          await readText(page, id, starts),
          content,
          `${engineName} ${id} s=${size}`,
        );
      }
    }
    assertLines(
      await readText(page, "right-to-left", ["السطر الأول", "السطر الثاني", "بعد"]),
      rtlContent,
      `${engineName} right-to-left`,
    );
    const oneLine = await readText(page, "one-line", ["One"]);
    assert.equal(oneLine.content, spaced);
    assert.equal(oneLine.lineCount, 1, `${engineName}: one line stays one line`);
    const width = (id) =>
      page.evaluate(
        (id) =>
          document
            .getElementById(id)
            .shadowRoot.querySelector("rtgl-text")
            .getBoundingClientRect().width,
        id,
      );
    assert.equal(
      await width("one-line"),
      await width("single-spaces"),
      `${engineName}: repeated spaces collapse to one`,
    );

    assert.deepEqual(errors, []);
    console.log(
      `${engineName}: tooltip content keeps line breaks and blank lines from the attribute and the property, in every size and right to left`,
    );
  } finally {
    await browser.close();
  }
}
