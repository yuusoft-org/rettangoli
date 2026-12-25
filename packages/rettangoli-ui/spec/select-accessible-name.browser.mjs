// Run after bun run build:dev: node spec/select-accessible-name.browser.mjs.
// The select's trigger is named by its aria-label and the value it shows, as
// each browser computes the name. Without an aria-label the name still comes
// from the trigger's content.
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

const languages = [
  { value: "en", label: "English" },
  { value: "ja", label: "Japanese" },
];
const pixel =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const settle = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );

const mount = async (page, { attributes = {}, props = {}, dir = "ltr" }) => {
  await page.evaluate(
    ({ attributes, props, dir }) => {
      document.documentElement.dir = dir;
      const select = document.createElement("rtgl-select");
      for (const [name, value] of Object.entries(attributes)) {
        select.setAttribute(name, value);
      }
      Object.assign(select, props);
      document.body.replaceChildren(select);
    },
    { attributes, props, dir },
  );
  await settle(page);
};

const update = async (page, change, value) => {
  await page.evaluate(
    ([source, value]) =>
      new Function("select", "value", source)(
        document.querySelector("rtgl-select"),
        value,
      ),
    [change, value],
  );
  await settle(page);
};

await forEachEngine(async ({ name: engineName, browser }) => {
  const page = await newThemedPage(browser);
  const errors = collectPageErrors(page);
  await page.addScriptTag({ content: script });
  const read = await createAccessibilityReader(page, engineName);
  const trigger = () =>
    read(
      `document.querySelector("rtgl-select").shadowRoot.querySelector("#selectButton")`,
    );
  const assertName = async (expected, message) => {
    const node = await trigger();
    assert.equal(node.name, expected, `${engineName}: ${message}`);
    assert.equal(node.role, "button", `${engineName}: ${message}: role`);
  };

  const label = { "aria-label": "Language" };
  await mount(page, {
    attributes: label,
    props: { options: languages, selectedValue: "en" },
  });
  // The clear button is inside the trigger, but not in its name.
  assert.equal(await page.locator("rtgl-select #clearButton").count(), 1);
  await assertName("Language English", "label and value");

  await update(page, "select.selectedValue = value", "ja");
  await assertName("Language Japanese", "changed value");
  await update(page, "select.options = value", [
    { value: "ja", label: "Nihongo" },
    { value: "en", label: "English" },
  ]);
  await assertName("Language Nihongo", "changed options");
  await update(page, "select.setAttribute('aria-label', value)", "Site language");
  await assertName("Site language Nihongo", "changed label");
  await update(page, "select.selectedValue = value", null);
  await assertName("Site language Select an option", "nothing chosen");
  await update(page, "select.removeAttribute('aria-label')");
  await assertName("Select an option", "removed label");
  await update(page, "select.setAttribute('aria-label', value)", "Language");
  await assertName("Language Select an option", "added label");

  // The user's own choice and clear, without a selectedValue from the app.
  await mount(page, {
    attributes: { ...label, placeholder: "Choose one" },
    props: { options: languages },
  });
  await assertName("Language Choose one", "placeholder");
  await page.locator("rtgl-select #selectButton").click();
  await page.locator("rtgl-select #option1").click();
  await settle(page);
  await assertName("Language Japanese", "chosen by the user");
  // The page sets no icons, so the clear button has no size to click on.
  await page.locator("rtgl-select #clearButton").dispatchEvent("click");
  await settle(page);
  await assertName("Language Choose one", "cleared by the user");

  // Icons and images are decoration. Suffix text is part of the shown value.
  await mount(page, {
    attributes: { "aria-label": "Command" },
    props: {
      options: [
        { value: "copy", label: "Copy", icon: "text", shortcut: "Cmd+C" },
        { value: "cover", label: "Cover", imageSrc: pixel },
      ],
      selectedValue: "copy",
    },
  });
  await assertName("Command Copy Cmd+C", "icon and suffix text");
  await update(page, "select.selectedValue = value", "cover");
  await assertName("Command Cover", "image");

  await mount(page, {
    attributes: { ...label, disabled: "" },
    props: { options: languages, selectedValue: "en" },
  });
  await assertName("Language English", "disabled");
  assert.equal((await trigger()).disabled, true, `${engineName}: disabled`);

  await mount(page, {
    attributes: { "aria-label": "اللغة" },
    props: {
      options: [{ value: "ar", label: "العربية" }],
      selectedValue: "ar",
    },
    dir: "rtl",
  });
  await assertName("اللغة العربية", "right to left");

  // Without a usable label the content names the trigger, as before.
  for (const ariaLabel of [undefined, "", " "]) {
    await mount(page, {
      attributes: { "no-clear": "" },
      props: { options: languages, selectedValue: "en", ariaLabel },
    });
    await assertName("English", `ariaLabel ${JSON.stringify(ariaLabel)}`);
  }

  // rtgl-form passes the field's label to the select.
  await page.evaluate((options) => {
    document.documentElement.dir = "ltr";
    const form = document.createElement("rtgl-form");
    form.form = {
      fields: [{ name: "language", type: "select", label: "Language", options }],
      actions: { buttons: [] },
    };
    form.defaultValues = { language: "en" };
    document.body.replaceChildren(form);
  }, languages);
  await settle(page);
  const formTrigger = await read(
    `document.querySelector("rtgl-form").shadowRoot.querySelector("rtgl-select").shadowRoot.querySelector("#selectButton")`,
  );
  assert.equal(formTrigger.name, "Language English", `${engineName}: form field`);

  assert.deepEqual(errors, []);
  console.log(
    `${engineName}: the select's trigger is named by its label and the value it shows`,
  );
});
