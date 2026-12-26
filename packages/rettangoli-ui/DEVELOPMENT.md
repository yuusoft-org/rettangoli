# Development Guide

Canonical engineering contract for `packages/rettangoli-ui`.
`AGENTS.md` and this guide are intentionally merged here to keep one source of truth.

## Scope

`@rettangoli/ui` contains:

- primitives in `src/primitives/` (plain custom elements)
- FE-driven components in `src/components/` (built by `@rettangoli/fe`)
- visual test specs in `vt/`

## Primitive vs Component

### Primitive

A primitive is a low-level UI building block. It should be composable, predictable, and reusable across many contexts.

Primitive expectations:

- minimal API surface
- stable shared attrs and events
- no product-specific data contract
- mostly presentation and direct interaction behavior

### Component

A component is an opinionated composition for a complete workflow pattern and is built using `@rettangoli/fe`.

Component expectations:

- solves a real UI workflow end-to-end
- keeps the same naming/event conventions as primitives
- owns a richer data contract (`items`, `form`, `options`, and similar)
- remains interoperable with primitive layout and style attrs

## Library Design Goals

The interface should optimize for consistency more than local convenience.

Goals:

- one mental model for attrs, props, and events across all elements
- shared event semantics (`value-input` live, `value-change` commit)
- predictable responsive behavior (`sm-`, `md-`, `lg-`, `xl-`)
- token reuse instead of ad-hoc style variants
- primitives as stable atoms, components as workflow templates
- avoid duplicate components with overlapping responsibility

## Component Scope and Features

This is the intentional component surface and what each component is meant to provide.

| Component                | Primary Role                   | Core Features                                                                                          |
| ------------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `rtgl-accordion-item`    | toggled content section        | collapsible state, keyboard-operable header, label/content/slot                                        |
| `rtgl-breadcrumb`        | hierarchical navigation path   | item list, max collapse, separator icon, `item-click`                                                  |
| `rtgl-card`              | content surface container      | optional heading/description, size presets, slot body                                                  |
| `rtgl-dropdown-menu`     | contextual menu overlay        | positioned menu, item/label/separator rows, close + item events                                        |
| `rtgl-form`              | schema-driven form workflow    | field schema, default values, action buttons, form/action/extra events                                 |
| `rtgl-global-ui`         | app-level interaction layer    | alert/confirm/dropdown/form-dialog/component-dialog flows with promise-like API, toasts                |
| `rtgl-navbar`            | top app navigation shell       | configurable start area, right slot, start click event                                                 |
| `rtgl-page-outline`      | page section tracking          | target and scroll containers, active section offset                                                    |
| `rtgl-popover-input`     | inline edit with popover       | staged value editing in a popover, `value-change` on Submit                                            |
| `rtgl-select`            | single-choice selection        | options with optional icons/images, selected value, no-clear mode, add-option action                   |
| `rtgl-segmented-control` | inline single-choice selection | text or icon-only options, per-option hover tooltips, selected value, no-clear mode, add-option action |
| `rtgl-tag-select`        | multi-tag selection            | select-shaped options, selected value array, draft selection committed with Submit, add-option action  |
| `rtgl-sidebar`           | app/sidebar navigation         | header plus grouped items, selected item state, item/header events, public item-list scroll methods     |
| `rtgl-slider-input`      | synchronized numeric control   | linked slider + number input, min/max/step, optional slider range, input sizes, value events           |
| `rtgl-table`             | tabular data display           | column/row model, sortable headers, row click event                                                    |
| `rtgl-tabs`              | segmented single selection     | tab items, selected tab state, item click event                                                        |
| `rtgl-tooltip`           | short contextual hint          | controlled open/position/place/content, line breaks in content                                         |
| `rtgl-waveform`          | waveform media visualization   | canvas rendering, loading state, width/height sizing                                                   |

When adding a new component, document:

- the unique workflow it serves
- why existing components cannot cover it
- its canonical event and payload contract

## Repo Structure

```
src/
├── primitives/     # Web components built from scratch
├── components/     # Components built with @rettangoli/fe
├── styles/         # Attribute -> CSS mappings
├── deps/           # Helpers (e.g. createGlobalUI)
├── entry-*.js      # iife entry points
└── setup.js        # setup for @rettangoli/fe
vt/                 # Visual testing (rettangoli-vt)
```

## Source of Truth

For FE component contracts, canonical docs are:

- `packages/rettangoli-fe/docs/overview.md`
- `packages/rettangoli-fe/docs/view.md`
- `packages/rettangoli-fe/docs/store.md`
- `packages/rettangoli-fe/docs/handlers.md`
- `packages/rettangoli-fe/docs/schema.md`
- `packages/rettangoli-fe/docs/methods.md`
- `packages/rettangoli-fe/docs/constants.md`

If this file conflicts with FE docs, FE docs win.

## Required FE Component Contract

For every component under `src/components/<name>/`:

- required: `*.view.yaml`
- required: `*.schema.yaml`
- optional: `*.handlers.js`, `*.store.js`, `*.methods.js`, `*.constants.yaml`

`*.view.yaml` is view-only:

- allowed: `template`, `refs`, `styles`
- forbidden: `elementName`, `viewDataSchema`, `propsSchema`, `events`, `methods`, `attrsSchema`

`*.schema.yaml` is API metadata:

- `componentName` required
- `propsSchema` is runtime source of props contract
- `events` and `methods` documented here

## Interface Consistency Rules

These rules are mandatory to prevent drift across primitives and components:

- attributes are kebab-case
- props are camelCase and attrs normalize to props
- prefer short attrs (<= 4 chars) unless in the exception list below
- short token values should reuse existing style maps (for example `bgc=bg`, `c=fg`, `bc=bo`)
- event names are kebab-case and consistent across similar components

If you need a new attr or token, update the relevant style map in `src/styles/` and document the contract change.

## API Hygiene Rules

These rules are also mandatory and apply to every primitive/component API change:

- every public attr must be documented, or explicitly marked internal-only
- do not keep dead observed attrs; if an attr is observed, it must affect runtime behavior
- behavior attrs that users may toggle at runtime must be reactive after mount (include them in observed attrs and update behavior on change)
- if a style/control attr supports responsive prefixes, dependent JS behavior must resolve breakpoints the same way
- event default policy is explicit: events should bubble by default unless the docs state a specific exception
- `key` must have one consistent semantic across primitives (documented reset contract), or be removed from primitive public API; what it does on each element today is listed under "The `key` attribute"

## Runtime Semantics To Preserve

### Props and attributes

- components expose `props` only (no separate attrs API surface)
- both `name=value` and `:name=${expr}` feed `props` on component nodes
- attribute kebab-case normalizes to camelCase (`max-items` -> `maxItems`)
- `name=value` and `:name=${expr}` for the same prop on one node is invalid
- runtime read precedence is direct property value first, then attribute fallback

### Attribute values

- if JSON, value must be URI encoded
- boolean attribute parsing: only `true` means true; everything else is false
- prefer props for data and attrs for layout/styling

### Refs

- unprefixed ref key means ID match (`submitButton`)
- `#id` means explicit ID match, `.class` means class matching
- ID refs require camelCase IDs for matching
- reserved keys: `window`, `document`
- `deps.refs[key]` returns the element directly (not wrapper object)

### Events

- listener definition must include exactly one of `handler` or `action`
- action payload should be object; missing payload defaults to `{}`
- supported modifiers include `preventDefault`, `stopPropagation`, `stopImmediatePropagation`, `targetOnly`, `once`, `debounce`, `throttle`

### The `key` attribute

A change of `key` resets an element's state from its attributes. What resets depends on the element:

- `rtgl-input`, `rtgl-input-date`, `rtgl-input-time`, `rtgl-input-datetime`, `rtgl-input-duration`, `rtgl-input-number` and `rtgl-color-picker` show the `value` attribute again at once.
- `rtgl-textarea` shows the `value` attribute again on the next animation frame.
- `rtgl-slider` goes back to the `value` attribute, or to `min` (0 when unset) when there is none, on the next animation frame.
- `rtgl-checkbox` goes back to its `checked` and `indeterminate` attributes on the next animation frame.
- `rtgl-svg` resolves its icon again.
- `rtgl-button`, `rtgl-image`, `rtgl-text` and `rtgl-tag` observe `key`, but it resets no state. `rtgl-text` runs its normal style update on a change.
- `rtgl-view`, `rtgl-grid`, `rtgl-carousel`, `rtgl-dialog` and `rtgl-popover` do not observe it.
- FE components receive `key` as a prop and run their update handler when it changes. Only `rtgl-form` and `rtgl-slider-input` act on it: `rtgl-form` re-seeds its values from `defaultValues` and clears errors, `rtgl-slider-input` takes its value from the `value` prop again.

## Attributes vs Props Examples

```html
<rtgl-select selected-value="123" no-clear></rtgl-select>
```

```js
select.selectedValue = "123";
select.noClear = true;
```

```html
<rtgl-popover-input aria-label="Name" placeholder="Name"></rtgl-popover-input>
```

```js
popoverInput.ariaLabel = "Name";
popoverInput.placeholder = "Name";
```

## Breakpoints

Responsive attr prefixes are `sm-`, `md-`, `lg-`, `xl-`.
Keep naming consistent between JS (observed attrs) and CSS media behavior.

## Long Attribute Whitelist

These are valid exceptions to the short-attr rule:

- `disabled`
- `value`
- `placeholder`
- `autofocus`
- `aria-label`
- `ellipsis`
- `target`
- `placement`
- `target-id`
- `scroll-container-id`
- `offset-top`
- `title`
- `content`
- `overflow`
- `slider-min`
- `slider-max`
- `indeterminate`
- `maxlength`

## Form Field Types (rtgl-form)

A field's `type` values are kebab-case only (`inputType` is only the `text` / `password` option of `input-text`):

- `input-text`
- `input-date`
- `input-time`
- `input-datetime`
- `input-duration`
- `input-number`
- `input-textarea`
- `select`
- `segmented-control`
- `tag-select`
- `color-picker`
- `slider`
- `slider-with-input`
- `image`
- `popover-input`
- `checkbox`
- `section`
- `row`
- `read-only-text`
- `slot`

`section`, `row`, `read-only-text` and `slot` are display types and hold no value. `docs/form-design.md` describes each type.

### Form field paths

- every data field name must be a non-empty string
- dotted field paths are supported for nested values (`user.email`)
- path traversal uses own properties only
- bracket notation is not supported
- `__proto__`, `constructor`, and `prototype` are reserved and rejected in any path segment
- legacy flat dotted defaults are normalized to nested values when written

### Form sticky layout

- set the boolean `sticky` attribute on `rtgl-form` when it is mounted in a bounded-height surface
- sticky forms keep the header and action row visible while the form field region owns vertical scrolling
- `bottom-spacer` accepts a non-negative pixel value and adds that space to the end of the field scroller without moving sticky actions
- `sbv="touch|always"` forwards scrollbar visibility to the sticky field scroller only; the outer form container never receives it, and non-sticky forms ignore it because the caller owns the scroller (put `sbv` on that `sv` view)
- sticky forms establish their own full-height wrapper chain; `h=f` is not required on the form
- non-sticky forms using `h=f` preserve visible overflow so a bounded scrolling ancestor can reach the complete form
- the containing surface must provide a definite or capped height; use `rtgl-dialog` with `md-layout=fixed-top` for inset mobile dialogs

### Form validation messages

- fields without their own `required.message` or rule `message` use built-in English defaults
- apps replace defaults for every form with `setFormMessages` (plain strings, `{value}` for the rule's `value` or the field's `min` / `max`), read on each validation; unset keys and empty strings keep the English default
- `window.rtglFormMessages` is deprecated but still read after messages set with `setFormMessages`; keep it working until a major version removes it
- see `docs/form-design.md` "Default messages" for the keys

### Icons and default UI text

- apps set up the library with `setIcons`, `setUiMessages`, and `setFormMessages`, exported from the package and exposed as `window.rtgl` in the script-tag bundles (`src/registerGlobalApi.js`); do not add new `window.rtgl*` globals for configuration
- components and primitives fall back to built-in English text, such as `Select an option` or the `Close dialog` label, when the app passes none; new built-in text belongs in `DEFAULT_UI_MESSAGES` in `src/common/uiMessages.js`, read through `getUiMessage(key, values)` with `{name}` placeholders for inserted values, not as a literal in a store, view, or primitive, and the key table in the getting started docs
- elements that show icons or UI messages redraw when they change: FE components subscribe in `handleBeforeMount` and return the unsubscribe, primitives subscribe on connect, reapply their labels on every connect, and unsubscribe on disconnect
- shared state lives under versioned `Symbol.for("@rettangoli/ui/v1/…")` keys (`getSharedState` in `src/common/changeListeners.js`) because the script-tag bundles carry duplicate module copies; bump the version when a state's shape changes
- `window.rtglIcons` is deprecated but still read after icons set with `setIcons`; `rtgl ui build-svg` (`src/cli/buildSvg.js`) generates a script that calls `rtgl.setIcons` and falls back to that global only when loaded before the library; the ESM build never defines `window.rtgl`, so npm users register icons by calling `setIcons` themselves

### Form values and templates

- every string in the `form` prop is a jempl template, rendered with `context`, the current field values and `formValues`; user text with `${` or `#{` goes through `escapeFormText` (a named export of the package) or through `context`
- clearing a `select` or `segmented-control` removes the key from the form values instead of setting `null`; a never-touched one is `null`
- a changed `key` re-seeds the values from `defaultValues` and clears errors; changing `defaultValues` alone does not
- `reset()` returns to the current defaults: the `defaultValues` prop as it is at the call, or the object last given to `reset({ defaultValues })`, which replaces the prop until `key` changes or the form mounts again; `reset({ defaultValues })` leaves the form as a fresh mount with those defaults would and is the only form of the argument
- `required` treats whitespace-only text as empty for `input-text`, `input-textarea` and `popover-input` (the `freeText` types in `fieldTypes.js`); values are never trimmed
- `setValues({ values })` is the documented shape; a key replaces the whole value under it, so use dotted keys to set one nested field
- there is no public `setErrors` method, and `rtgl-form` does not implement `autofocus`

### Form padding

- `p` sets both internal form-padding axes and defaults to `md`
- `ph` and `pv` override the horizontal and vertical axes independently
- use `ph=md pv=none` when a surrounding vertical layout owns the form spacing

## Events: Naming and Payloads

### Naming rules

- kebab-case only (for example `item-click`, `form-change`)
- use suffixes consistently: `*-click`, `*-change`, `*-input`, plus `open` and `close`
- value inputs emit `value-input` (live) and `value-change` (commit)
- avoid camelCase event names and inconsistent word order

### Payload rules

- always use `CustomEvent` with a `detail` object
- value changes include `detail.value`
- list/selection events include `detail.item` and `detail.index` when available
- form events include `detail.values`, and field events also `detail.name` and `detail.value`
- events bubble by default; use `composed: true` only when crossing shadow boundaries is required

### Recommended payload shapes

```js
detail: { value }
detail: { value, label, index, item }
detail: { name, value, values }
detail: { actionId, values }
detail: {}
```

### Events by element

The rules above are the target. This table records what each element emits today. A "no" under Bubbles or a "yes" under Composed marks where an element differs from the default policy. Bubbling events are not composed unless the table says so, so they do not cross a shadow root.

| Element | Event | `detail` | Bubbles | Composed |
| --- | --- | --- | --- | --- |
| `rtgl-input`, `rtgl-input-date`, `rtgl-input-time`, `rtgl-input-datetime`, `rtgl-textarea` | `value-input`, `value-change` | `{ value }` (string) | yes | no |
| `rtgl-input-number` | `value-input`, `value-change` | `{ value }` (number, or `null` when empty); only `value-change` clamps to `min` / `max` | yes | no |
| `rtgl-input-duration` | `value-input`, `value-change` | `{ value }` (milliseconds, or `null` when empty) | yes | no |
| `rtgl-slider` | `value-input`, `value-change` | `{ value }` (number) | yes | no |
| `rtgl-color-picker` | `value-input`, `value-change` | `{ value }` (`#rrggbb`) | yes | no |
| `rtgl-checkbox` | `value-change` | `{ value }` (boolean) | yes | no |
| `rtgl-carousel` | `index-change` | `{ index }` | yes | no |
| `rtgl-dialog`, `rtgl-popover` | `close` | `{}` | yes | no |
| `rtgl-popover` | `positioned` | `{ left, top, place }` | yes | yes |
| `rtgl-tag` | `remove-click` | `{ value }` | yes | yes |
| `rtgl-select`, `rtgl-segmented-control` | `value-change` | `{ value, label, index, item }`; when the user clears the selection `value`, `label` and `item` are `undefined` and `index` is `null` | yes | no |
| `rtgl-select`, `rtgl-segmented-control` | `add-option-click` | none | yes | no |
| `rtgl-tag-select` | `value-change` | `{ value, operation, changedValue, label, index, item }`; `value` is the array, sent when the user presses Submit | yes | no |
| `rtgl-tag-select` | `draft-value-change` | `{ value }` (array) | yes | no |
| `rtgl-tag-select` | `open-change` | `{ open }` | yes | no |
| `rtgl-tag-select` | `add-option-click` | none | yes | yes |
| `rtgl-popover-input` | `value-change` | `{ value }`, sent when the user presses Submit | yes | no |
| `rtgl-slider-input` | `value-input`, `value-change` | `{ value }` (number; `value-input` is `null` while the number box is empty) | yes | no |
| `rtgl-form` | `form-input`, `form-change`, `form-field-event`, `form-section-action`, `form-action` | see `docs/form-design.md` | yes | no |
| `rtgl-tabs` | `item-click` | `{ id }` | no | no |
| `rtgl-sidebar` | `header-click` | `{ path }` | yes | yes |
| `rtgl-sidebar` | `item-click` | `{ item }` | yes | yes |
| `rtgl-navbar` | `start-click` | `{ path }` | no | no |
| `rtgl-breadcrumb` | `item-click` | `{ id, path, href, item, index, trigger }` | no | no |
| `rtgl-dropdown-menu` | `item-click` | `{ index, indexPath, item, id, path, href, trigger }` | no | no |
| `rtgl-dropdown-menu` | `close` | none | no | no |
| `rtgl-table` | `row-click` | `{ rowIndex, rowData }` | no | no |
| `rtgl-table` | `header-click` | `{ column, direction, sortInfo }` | no | no |

`rtgl-view`, `rtgl-grid`, `rtgl-text`, `rtgl-button`, `rtgl-image`, `rtgl-svg`, `rtgl-accordion-item`, `rtgl-card`, `rtgl-page-outline`, `rtgl-tooltip` and `rtgl-waveform` emit no custom events. `rtgl-global-ui` reports through the promises of `createGlobalUI`.

`close` from `rtgl-dialog` and `rtgl-popover` means the user asked to close, by Escape or a click on the backdrop; the overlay stays open until the parent removes `open`. It bubbles, so a `close` listener on a dialog also receives the `close` of a popover inside its content. Check `event.target === event.currentTarget` there.

## Custom Elements (public surface)

Primitives exported via `src/index.js` and registered in `src/entry-iife-*.js`:

- `rtgl-carousel`, `rtgl-grid`, `rtgl-view`, `rtgl-text`, `rtgl-tag`, `rtgl-button`, `rtgl-image`, `rtgl-svg`
- `rtgl-input`, `rtgl-input-date`, `rtgl-input-time`, `rtgl-input-datetime`, `rtgl-input-duration`, `rtgl-input-number`, `rtgl-textarea`
- `rtgl-slider`, `rtgl-color-picker`, `rtgl-checkbox`
- `rtgl-dialog`, `rtgl-popover`

### `rtgl-carousel`

- use for slotted horizontal slide navigation with built-in interaction behavior
- direct child elements are treated as slides and receive managed width + snap positioning
- public attrs:
  - `index` for the active slide index
  - `sw` for slide width (`1/1fb`, `4/5fb`, `320`, `80%`, and similar)
  - `sna` for slide snap alignment (`start`, `center`, `end`); `center` also adds edge padding so the first and last slides can rest centered
  - `snap` to enable or disable scroll snapping (`true` by default, set `snap="false"` for free scroll)
  - `g` for inter-slide gap
  - `spi` for `scroll-padding-inline`
  - `sbh` for scroll behavior
  - `nav` controls previous/next arrow visibility; arrows are shown by default, set `nav="false"` to hide them
  - boolean `pager` to show pager dots when you explicitly want them
- public methods:
  - `goTo(index)`
  - `next()`
  - `prev()`
- public property:
  - `snap` boolean for enabling or disabling scroll snap behavior
- emits `index-change` with `detail.index`
- pointer drag is built in for desktop mouse interaction; touch and trackpad continue to use native scrolling
- use a wrapper `rtgl-view` when you need surrounding padding, headings, or surface styling

### `rtgl-view`

- use for 1D layout, flex composition, scrolling surfaces, and generic containers
- `sh` enables horizontal overflow with `overflow-x: auto`
- `sv` enables vertical overflow with `overflow-y: auto`
- a single-axis flag clips the opposite axis; use both flags when both axes must scroll
- `sh` / `sv` keep the custom-element host as the actual native overflow scroller; do not move scrolling into an internal viewport or proxy `scrollTop`, `scrollLeft`, methods, dimensions, or events
- every scrolling surface uses the shared shadow-DOM overlay track/thumb automatically; there is no native-visible or opt-in scrollbar mode
- hide the complete browser-painted rail with `scrollbar-width: none` and the whole-scrollbar WebKit fallback; never style its individual native subparts
- use a 4px painted track/thumb with the vertical bar inset 1px from the inline edge and the horizontal bar inset 2px from the bottom edge; use a 10px radius and 60% / 70% / 80% normal, hover, and active opacity; retain the larger edge-aligned transparent pointer target and never let these visuals affect layout
- the overlay layer must remain out of flex/grid flow, reserve zero gutter, contain no arrow controls, and leave host scroll/client dimensions unchanged
- the overlay layer must paint and receive pointer input above positioned/slotted user content at every authored `z-index`; isolate that priority inside the scrolling host so neighboring and browser top-layer UI remain above the scroll surface according to the host's own stacking order
- scrolling hosts establish a positioning context for the overlay when `pos` is otherwise unset; preserve explicit responsive `pos` values for the host's own positioning mode and document that absolutely positioned children resolve against the host
- tracks are thin, hidden at rest, shown on host mouse hover, shown while touch- or pen-driven scrolling continues (hidden again after one idle second), and kept visible during pointer-captured thumb dragging
- `sbv` (scrollbar visibility) opts a single `sh` / `sv` host into a visible overlay at rest: `sbv="always"` keeps overflowing axes visible and draggable on every device; `sbv="touch"` does so only when the primary input cannot hover (`@media (hover: none)`) and keeps hover reveal otherwise; unset or unknown values keep the default reveal rules; it affects only that host, not nested scrollers, does nothing without `sh` / `sv`, has no responsive variants, and is CSS-only so runtime changes apply immediately
- implicit keyboard focus on a scroll surface uses the shared inset focus ring; forced-colors mode uses an inset system-color outline
- there is no always-hidden or browser-painted scrollbar mode; every `sh` / `sv` surface uses the same overlay, and `sbv` only changes when that overlay is shown
- use the existing scrollbar tokens for all paint and thickness; never add fixture-specific component colors
- controller lifecycle must clean up scroll/load/resize/slot listeners, observers, animation frames, and pointer capture on disconnect
- create the overlay DOM and observers lazily only for hosts that declare `sh` / `sv` (including responsive variants); do not suppress browser paint for unrelated CSS-driven overflow
- raw CSS passthrough attrs with responsive variants include:
  - `ar` for `aspect-ratio`
  - `bgi`, `bgs`, `bgp`, `bgr` for background image styling
- prefer these attrs over ad-hoc inline style when the property is part of the shared primitive surface

### `rtgl-dialog`

- `aria-label` names the native dialog before it takes focus. Changing or removing the attribute updates the name immediately.
- dialog content padding defaults to `lg`
- `p` sets both content-padding axes; `ph` and `pv` override the horizontal and vertical axes independently
- `p`, `ph`, and `pv` accept `none`, `xs`, `sm`, `md`, `lg`, and `xl`
- `layout=top` and responsive variants such as `md-layout=top` keep natural content height and let the native dialog own overflow scrolling
- Dialog widths prefer `dvw`, with legacy `vw` fallbacks. This keeps dialogs sized to the current window when iPad WebKit retains stale legacy viewport units after backgrounding.
- `layout=fixed` locks the content surface to the full viewport
- `layout=fixed-top` keeps the surface top-aligned with a standard top inset and a 36% viewport-height bottom inset; it clips outer overflow so a bounded child such as `rtgl-form` can scroll internally
- `fixed-top` preserves its asymmetric viewport insets independently of content padding; `p=none` removes content padding and horizontal gutters without removing the top and bottom insets

### `rtgl-text` and `rtgl-tag`

- both write sizing declarations into the host's inline `style`: `width`, `min-width`, `flex-grow`, `flex-shrink` and `flex-basis`, set from `w` or cleared when `w` is absent; `rtgl-text` also writes `overflow`, `text-overflow`, `white-space`, `overflow-wrap` and `word-break` for `ellipsis` and `break-long-tokens`
- a consumer inline `style` that sets one of those properties (for example `min-width`, `flex: 0 0 auto` or `white-space: pre-line`) is cleared when the element connects and when `w` changes; `rtgl-text` also clears them when `key`, `ellipsis` or `break-long-tokens` changes
- `rtgl-dialog` adds and removes `break-long-tokens` on the `rtgl-text` elements in its content, so they are reset again each time the dialog syncs its content
- put such declarations in a stylesheet rule or on a wrapper element; while `w` is set, its inline width and flex values win over an outer stylesheet
- when the `style` attribute is replaced later, `rtgl-text` writes the declarations that `w`, `ellipsis` and `break-long-tokens` ask for again and keeps the rest; `rtgl-tag` does not observe `style`, so its `w` width is lost until `w` changes again

### `rtgl-input`

- native text, password, date, time, and datetime inputs always use `box-sizing: border-box`
- default height is 32px; `s=sm` is 24px, including borders and padding
- explicit and responsive `w`, `h`, and `wh` dimensions describe the complete native control
- standalone and form inputs share these sizing rules; `data-form-row` does not change the box model

### `rtgl-input-number`

- uses `box-sizing: border-box` and the same sizes as `rtgl-input`: 32px by default and 24px with `s=sm`, including borders and padding
- explicit and responsive `w`, `h`, and `wh` dimensions describe the complete native control
- `rtgl-slider-input` passes its `s` to its number input, so it takes the same sizes

### `rtgl-grid`

- use for explicit 2D column layouts
- `cols` and `sm-cols` / `md-cols` / `lg-cols` / `xl-cols` accept positive integers and render equal-width tracks
- shared spacing, sizing, border, background, visibility, overflow, and link attrs follow the same conventions as `rtgl-view`; `sh`, `sv`, and their responsive variants, plus `sbv`, use the same overlay-scrollbar contract
- flex-only attrs such as `d`, `wrap`, `no-wrap`, `ah`, and `av` do not apply

Components built via `@rettangoli/fe`:

- `rtgl-select`, `rtgl-segmented-control`, `rtgl-tag-select`, `rtgl-dropdown-menu`, `rtgl-tooltip`, `rtgl-popover-input`
- `rtgl-form`, `rtgl-slider-input`, `rtgl-table`
- `rtgl-tabs`, `rtgl-sidebar`, `rtgl-navbar`, `rtgl-breadcrumb`
- `rtgl-accordion-item`, `rtgl-card`, `rtgl-page-outline`, `rtgl-waveform`, `rtgl-global-ui`

If a component is not intended to be public, document that and avoid public examples.

## Migration Reality

The repo is mid-migration to mandatory `.schema.yaml`.
Legacy component view files may still contain old API keys. When touching a component, prefer migrating it fully in the same change.

## Editing Rules

- do not hand-edit generated output in `.rettangoli/`, `.temp/`, or `dist/` unless explicitly requested
- keep changes scoped; avoid unrelated formatting churn
- preserve existing component public behavior unless task explicitly changes behavior
- for new components, update `rettangoli.config.yaml` and `vt` specs when needed

## Local Dev Setup

Install:

```bash
npx i -g rtgl
bun install
```

Build:

```bash
bun run build
bun run build:dev
```

## Required Validation Commands

Run from `packages/rettangoli-ui/`:

```bash
bun run check:contracts
bun run build:dev
```

If UI behavior changed:

```bash
bun run vt:generate
bun run vt:report
```

Accept intended baselines:

```bash
bun run vt:accept
```

Fonts in native controls:

- The browser gives `button`, `input`, `select` and `textarea` a font of its own, and the reset in `base.css` can't reach into a shadow root. Set `font-family: inherit` on every native control that shows text, and add it to the list in `spec/control-font.browser.mjs`.

Right-to-left rules for source changes:

- Component styles use logical properties so they mirror under `dir="rtl"`: `margin-inline-start`, `padding-inline-end`, `border-inline-start`, `inset-inline-end`, `text-align: start`. `spec/logicalProperties.spec.js` fails on a physical `margin-left`, `padding-right`, `border-left`, `text-align: left` or `float` in `src`; add an entry to its allow list, with the reason, only when a style must stay physical.
- Use `:dir(rtl)` for a rule that differs under right to left, such as mirroring a directional icon.
- In JavaScript, read direction with `src/common/direction.js` (`isRtl`, `getInlineArrowKeys`, `getInlineEdge`) at the moment it is needed. Do not cache it: `dir` can change at runtime.
- Anchor a popover at the start or end edge of its trigger with `getInlineEdge`, not at `rect.left` or `rect.right`.
- User docs: `apps/rettangoli.dev/pages/ui/docs/introduction/right-to-left.md`.

Right-to-left specs:

- Add `dir: rtl` to a spec's frontmatter to render its page with `dir="rtl"` on `<html>`. `vt/templates/default.html` reads the key; specs without it are unchanged.
- Name the file with an `-rtl` suffix and keep it in the component's folder, next to the left-to-right spec it mirrors (`basic.html` and `basic-rtl.html`).
- `l` and `r` in attributes (`ml`, `pr`, `bwl`, `edge="r"`, `place="rs"`) mean the start and end of the reading direction. Specs that pin this down assert on measured geometry and name the physical side they expect, for example `primitives/view/view-logical-sides-rtl.html` and `components/tooltip/placements-rtl.html`.
- Cover a `dir` attribute on a subtree when a component must keep its physical sides (`primitives/view/view-nested-direction-rtl.html`).
- A spec whose subject is text (labels, placeholders, truncation, table cells, menus, messages) uses real Arabic or Hebrew strings, and says so in its title (`- RTL - Arabic Text`). English text under `dir="rtl"` is reordered around its punctuation and hides shaping, truncation and mixed-direction bugs. Keep Latin for what stays Latin in a real app: email addresses, shortcuts, product names, numbers.
- A spec whose subject is layout (margins, edges, borders, positioning) keeps the same text as the left-to-right spec it mirrors, so the two screenshots can be compared side by side.
- The VT Docker image has no Arabic sans-serif font. Arabic renders with FreeSerif and Hebrew with Liberation Sans, so capture these specs in Docker, not on the host.

Temporary VT skips (as of 2026-02-11):

- `vt/specs/components/select/basic.html`
- `vt/specs/components/select/object-value.html`
- `vt/specs/components/select/overflow.html`
- `vt/specs/components/select/select-with-add-option.html`
- `vt/specs/components/select/select-placeholder.html`
- `vt/specs/components/select/select-selected.html`
- `vt/specs/components/sidebar/basic-1.html`
- `vt/specs/components/sidebar/basic-2.html`
- `vt/specs/components/sidebar/basic-3.html`
- `vt/specs/components/sidebar/basic-4.html`
- `vt/specs/components/sidebar/basic-5.html`
- `vt/specs/components/sidebar/basic-6.html`
- `vt/specs/components/sidebar/basic-7.html`
- These specs currently set `skipScreenshot: true` due intermittent CI rendering drift. Remove the skip once stabilized.
- `vt/specs/components/tooltip/basic.html` currently omits the final step screenshot due intermittent CI tooltip wrapping drift.

Serve VT output:

```bash
bun run serve
```

Then open `http://localhost:3000/view`.

For state-preserving component and VT development, run the UI watcher:

```bash
bun run watch
```

Open a candidate page on the watcher URL, for example
`http://localhost:3001/candidate/components/accordion-item/basic.html`.
Compatible edits to FE-driven components under `src/components/`, especially
their YAHTML (`.view.yaml`) files, update existing component instances without
replacing their stores or surrounding page state. The watcher also regenerates
edits under `vt/specs/` and `vt/templates/` and morphs the current generated
HTML in place. Custom-element/store identity, uncontrolled form values, focus,
selection, and page or nested scroll positions are retained. A generation
error keeps the last valid candidate and displays the error in the browser;
fixing the source applies the next valid update. Primitive modules under
`src/primitives/` and their transitive style/helper modules also update through
stable custom-element registrations. Existing primitive hosts, light DOM,
focus, form state, and scroll positions remain in place; `rtgl-view` and
`rtgl-grid` replace their stylesheet and overlay-scrollbar controller on the
same host without leaving an old controller or layer behind.

Primitive HMR deliberately reloads the document when a browser-captured
custom-element contract changes: observed attributes, base-element family,
form association, constructor-owned listeners/state, or shadow/state schema.
Compilation or update errors keep the last working implementation so a later
valid edit can recover. Production bundles continue to register the primitive
classes directly and do not include the development shell behavior.

## Theme / CSS

Load CSS in two steps:

1. `src/themes/base.css`
2. one theme file, e.g. `src/themes/theme-rtgl-slate.css` or `src/themes/theme-catppuccin.css`

Reference files for VT examples:

- `vt/static/public/base.css`
- `vt/static/public/theme-rtgl-slate.css`
- `vt/static/public/theme-rtgl-mono.css`
- `vt/static/public/theme-catppuccin.css`

## Suggested Change Flow

1. Read component files (`view`, `store`, `handlers`, optional `methods/constants`).
2. Add or migrate `schema` first.
3. Clean `view` to view-only keys.
4. Run `bun run check:contracts`.
5. Run `bun run build:dev`.
6. If UI changed, run VT and update baselines only when intended.

## Checklist (before PR)

- attrs are kebab-case and short unless whitelisted
- props are camelCase
- token values match existing style maps
- event names and payloads follow this contract
- docs updated when API behavior changes
- contracts/build/VT checks run as applicable

## Form accessibility and keyboard behavior

Input primitives (`rtgl-input` and date/time/duration variants,
`rtgl-input-number`, `rtgl-textarea`, `rtgl-slider`, `rtgl-color-picker`, and
`rtgl-checkbox`) forward `aria-label`, `aria-description`, `aria-required`, and
`aria-invalid` to their native control (`aria-required` applies to text/number,
date/time/duration, textarea, and checkbox inputs). These attributes update and clear at
runtime. Form fields supply their label, description, required state, and
validation error automatically; text is forwarded across shadow roots rather
than using ID references that cannot resolve across those boundaries. Composite
form controls accept the corresponding camelCase props too; required state is
exposed on the select listbox and numeric/text editors, while button groups
expose their name, description, and validation state.

Enter submits the form's default validating action (or first action when none
validates). A disabled action or form cannot submit. Focused buttons retain their
own activation, and multiline editing, IME composition, modified Enter, and
already handled key events do not submit.

`rtgl-select` supports Enter/Space/Arrow keys to open, arrows and Home/End to
navigate options, typing to find labels, Enter/Space to choose, and Escape to
close and return focus. Search fields support arrows to enter the filtered list.
`rtgl-tabs` exposes a tab list with one tab stop, arrows and Home/End to move
focus, and Enter/Space to emit `item-click`; the parent still controls
`selected-tab`. Both controls accept `aria-label` for a contextual accessible
name. A select's trigger is named by its `aria-label` followed by the value or
placeholder it shows. Keyboard focus remains visible and scrolls the active
option into view.
The tabs' keyboard position survives unrelated renders; changing `selected-tab`
makes the selected tab the sole tab stop again.

`rtgl-slider-input` preserves empty and partial numeric drafts while typing.
The slider keeps the last valid value. Committing an empty draft restores that
value; committing a number applies the configured bounds. A maximum of zero is
valid. `min` and `max` bound the value and the number input; `slider-min` and
`slider-max` set a smaller range for the slider alone, and default to `min`
and `max`. A value past the slider's range keeps its number, with the thumb at
the nearer end.

`rtgl-global-ui` always renders its top and bottom toast layers, empty when
there are no toasts, as polite live regions: a region that arrives together with
its text is not announced. Each toast and its text are keyed by the toast's id,
so that a toast that leaves does not draw the others again and have them
announced twice. An open modal dialog or popover makes the regions inert, so
toasts shown meanwhile may not be announced.
