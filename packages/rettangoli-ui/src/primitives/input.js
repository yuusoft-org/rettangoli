import { fieldAriaAttributes, forwardFieldAria } from "../accessibility/field.js";
import { css, permutateBreakpoints, createResponsiveStyleBuckets } from "../common.js";
import { parseMaxLength } from "../common/textLength.js";
import { RettangoliInputBaseElement } from "./input-base.js";
import cursorStyles from "../styles/cursorStyles.js";
import marginStyles from "../styles/marginStyles.js";

const inputStyleMapKeys = ["mt", "mr", "mb", "ml", "m", "mh", "mv", "cur"];

// Internal implementation without uhtml
class RettangoliInputElement extends RettangoliInputBaseElement {
  static styleSheet = null;

  static inputSpecificAttributes = [
    "type",
    "disabled",
    "min",
    "max",
    "step",
    "maxlength",
    "s",
  ];

  static initializeStyleSheet() {
    if (!RettangoliInputElement.styleSheet) {
      RettangoliInputElement.styleSheet = new CSSStyleSheet();
      RettangoliInputElement.styleSheet.replaceSync(css`
        :host {
          display: contents;
        }
        /* A field pinned to left-to-right content still lines up with the
           start edge of a right-to-left page. */
        :host(:dir(rtl)) input[dir="ltr"] {
          text-align: right;
        }
        input {
          box-sizing: border-box;
          font-family: inherit;
          background-color: var(--background);
          font-size: var(--sm-font-size);
          font-weight: var(--sm-font-weight);
          line-height: var(--sm-line-height);
          letter-spacing: var(--sm-letter-spacing);
          border: 1px solid var(--ring);
          border-radius: var(--border-radius-lg);
          padding-inline-start: var(--spacing-md);
          padding-inline-end: var(--spacing-md);
          height: 32px;
          color: var(--foreground);
          outline: none;
        }
        :host([s="sm"]) input {
          font-size: var(--xs-font-size);
          font-weight: var(--xs-font-weight);
          line-height: var(--xs-line-height);
          letter-spacing: var(--xs-letter-spacing);
          padding-inline-start: var(--spacing-md);
          padding-inline-end: var(--spacing-md);
          height: 24px;
        }
        input:focus {
          border-color: var(--foreground);
        }
        input:focus-visible {
          outline: var(--focus-ring-outline, none);
          box-shadow: inset 0 0 0 2px var(--ring);
        }
        input:disabled {
          cursor: not-allowed;
        }
        input[type="date"],
        input[type="time"],
        input[type="datetime-local"] {
          color: var(--foreground);
          min-width: 0;
        }
        input[type="date"]::-webkit-calendar-picker-indicator,
        input[type="time"]::-webkit-calendar-picker-indicator,
        input[type="datetime-local"]::-webkit-calendar-picker-indicator {
          cursor: pointer;
          border-radius: var(--border-radius-sm);
          opacity: 1;
          padding: 2px;
        }
        input[type="date"]::-webkit-datetime-edit,
        input[type="time"]::-webkit-datetime-edit,
        input[type="datetime-local"]::-webkit-datetime-edit {
          color: var(--foreground);
        }
        input[type="date"]::-webkit-datetime-edit-fields-wrapper,
        input[type="time"]::-webkit-datetime-edit-fields-wrapper,
        input[type="datetime-local"]::-webkit-datetime-edit-fields-wrapper {
          padding: 0;
        }
        input[type="date"]::-webkit-date-and-time-value,
        input[type="time"]::-webkit-date-and-time-value,
        input[type="datetime-local"]::-webkit-date-and-time-value {
          text-align: start;
        }
        ${marginStyles}
        ${cursorStyles}
      `);
    }
  }

  constructor() {
    super();
    RettangoliInputElement.initializeStyleSheet();
    this.shadow = this.attachShadow({ mode: "open" });
    this.shadowRoot.adoptedStyleSheets = [RettangoliInputElement.styleSheet];

    // Initialize style tracking properties
    this._styles = createResponsiveStyleBuckets();
    this._lastStyleString = "";

    // Create initial DOM structure
    this._inputElement = document.createElement('input');
    this._syncTextDirection();
    this._styleElement = document.createElement('style');

    this.shadowRoot.appendChild(this._styleElement);
    this.shadowRoot.appendChild(this._inputElement);

    // Bind event handlers
    this._inputElement.addEventListener('input', this._onInput);
    this._inputElement.addEventListener('change', this._onChange);
  }

  static get observedAttributes() {
    return [
      ...fieldAriaAttributes,
      "key",
      "type",
      "placeholder",
      "disabled",
      "value",
      "min",
      "max",
      "step",
      "maxlength",
      "s",
      ...permutateBreakpoints([
        ...inputStyleMapKeys,
        "wh",
        "w",
        "h",
        "hide",
        "show",
        "op",
        "z",
      ])
    ];
  }

  get value() {
    return this._inputElement.value;
  }

  set value(newValue) {
    this._inputElement.value = newValue;
    this._syncTextDirection();
  }

  // A text field takes its direction from what the user typed, so
  // right-to-left text reads correctly on a left-to-right page and the
  // reverse. An empty field, and a date or time field, follows the page.
  // Subclasses set `_fixedTextDirection` to pin the direction.
  _syncTextDirection() {
    const input = this._inputElement;
    if (this._fixedTextDirection) {
      input.dir = this._fixedTextDirection;
      return;
    }

    const isText = input.type === "text" || input.type === "password";
    if (isText && input.value !== "") {
      input.dir = "auto";
    } else {
      input.removeAttribute("dir");
    }
  }

  focus() {
    this._inputElement.focus();
  }

  _emitValueEvent(eventName) {
    this.dispatchEvent(new CustomEvent(eventName, {
      detail: {
        value: this._inputElement.value,
      },
      bubbles: true,
    }));
  }

  _onInput = () => {
    this._syncTextDirection();
    this._emitValueEvent('value-input');
  };

  _onChange = () => {
    this._emitValueEvent('value-change', { commit: true });
  };

  attributeChangedCallback(name, oldValue, newValue) {
    if (forwardFieldAria(this._inputElement, name, newValue)) return;
    if (oldValue === newValue) {
      return;
    }

    if (name === "key") {
      this._syncValueAttribute();
      return;
    }

    if (name === "value") {
      this._syncValueAttribute();
      return;
    }

    if (name === "placeholder") {
      this._syncPlaceholderAttribute();
      return;
    }

    // Handle input-specific attributes first
    if (RettangoliInputElement.inputSpecificAttributes.includes(name)) {
      this._updateInputAttributes();
      return;
    }

    this.updateStyles();
  }

  _syncValueAttribute() {
    this._inputElement.value = this.getAttribute("value") ?? "";
    this._syncTextDirection();
  }

  _updateInputAttributes() {
    const requestedType = this.getAttribute("type");
    const allowedTypes = new Set(["text", "password", "date", "time", "datetime-local"]);
    const type = allowedTypes.has(requestedType) ? requestedType : "text";
    const min = this.getAttribute("min");
    const max = this.getAttribute("max");
    const step = this.getAttribute("step");
    const maxLength = parseMaxLength(this.getAttribute("maxlength"));
    const isDisabled = this.hasAttribute('disabled');

    this._setOrRemoveInputAttribute("type", type);
    this._syncTextDirection();
    this._setOrRemoveInputAttribute("min", min);
    this._setOrRemoveInputAttribute("max", max);
    this._setOrRemoveInputAttribute("step", step);
    this._setOrRemoveInputAttribute("maxlength", maxLength);

    if (isDisabled) {
      this._inputElement.setAttribute("disabled", "");
    } else {
      this._inputElement.removeAttribute("disabled");
    }
  }

  connectedCallback() {
    this._updateInputAttributes();
    this._syncValueAttribute();
    this._syncPlaceholderAttribute();
    this.updateStyles();
  }
}

// Export factory function to maintain API compatibility
export default ({ render, html }) => {
  // Note: render and html parameters are accepted but not used
  // This maintains backward compatibility with existing code
  return RettangoliInputElement;
};
