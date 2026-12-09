---
template: docs
_bind:
  docs: docs
title: Tooltip
tags: documentation
sidebarId: rtgl-tooltip
---

A lightweight floating hint component for short contextual help.

## Quickstart

```html codePreview
<rtgl-button id="help-btn">Show Tooltip</rtgl-button>
<rtgl-tooltip id="tooltip" content="Helpful context" place="t"></rtgl-tooltip>

<script>
  const button = document.getElementById("help-btn");
  const tooltip = document.getElementById("tooltip");

  button.addEventListener("click", () => {
    const rect = button.getBoundingClientRect();
    if (tooltip.hasAttribute("open")) {
      tooltip.removeAttribute("open");
      return;
    }
    tooltip.setAttribute("x", String(rect.left + rect.width / 2));
    tooltip.setAttribute("y", String(rect.top - 2));
    tooltip.setAttribute("open", "");
  });
</script>
```

## API

| Name | Attribute | Type | Default |
| --- | --- | --- | --- |
| Open | `open` | boolean | - |
| Position X | `x` | number | `0` |
| Position Y | `y` | number | `0` |
| Place | `place` | popover place token (`t`, `ts`, `te`, `r`, `rs`, `re`, `b`, `bs`, `be`, `l`, `ls`, `le`) | `t` |
| Size | `s` | `sm`, `md`, `lg` | `sm` |
| Content | `content` | string | `""` |

## Behavior

### Behavior & precedence

- Controlled by `open`.
- Uses explicit `x`/`y` positioning.
- `place` controls orientation relative to anchor point.
- `place` follows the reading direction: under `dir="rtl"`, `place="r"` opens to the left of the anchor. See [Right-to-Left](/ui/docs/introduction/right-to-left).
- `s` controls tooltip padding, text scale, and max width presets.
- A line break in `content` starts a new line, and a blank line stays blank.
  Other spaces collapse to one, and long lines wrap at the max width. Write a
  line break as `&#10;` in an HTML attribute, or as `\n` when you set the
  `content` property.
- Opens in the browser top layer, so it paints above open dialogs and popovers
  wherever it sits in the DOM, and is not clipped by transformed or
  `overflow: hidden` ancestors. The page beneath stays interactive.
- Browsers without the Popover API (before Safari 17, Chrome 114, Firefox 125)
  open it as a non-modal dialog instead; there, place the tooltip inside an
  open dialog or popover so it renders above it.

## Line Breaks

```html codePreview
<rtgl-button id="terms-btn">Show Terms</rtgl-button>
<rtgl-tooltip
  id="terms-tooltip"
  content="Free for commercial use.&#10;Credit the author.&#10;&#10;Do not resell the files on their own."
  place="t"
></rtgl-tooltip>

<script>
  const termsButton = document.getElementById("terms-btn");
  const termsTooltip = document.getElementById("terms-tooltip");

  termsButton.addEventListener("click", () => {
    const rect = termsButton.getBoundingClientRect();
    if (termsTooltip.hasAttribute("open")) {
      termsTooltip.removeAttribute("open");
      return;
    }
    termsTooltip.setAttribute("x", String(rect.left + rect.width / 2));
    termsTooltip.setAttribute("y", String(rect.top - 2));
    termsTooltip.setAttribute("open", "");
  });
</script>
```
