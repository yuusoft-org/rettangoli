// @vitest-environment jsdom

import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";

import {
  handleBeforeMount,
  handleClickMenuItem,
  handleDocumentPointerMove,
  handleMenuItemKeyDown,
  handleMenuItemPointerEnter,
  handleMenuItemPointerLeave,
  handleMenuPanelScroll,
  handleMenuPanelPointerEnter,
  handleMenuPanelPointerLeave,
  handleOnUpdate,
  handlePopoverPositioned,
} from "../src/components/dropdown-menu/dropdown-menu.handlers.js";

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

const createStore = () => {
  const state = {
    openIndexPath: [],
    activeIndexByDepth: [],
  };

  return {
    state,
    getState: () => state,
    resetInteraction: vi.fn(() => {
      state.openIndexPath = [];
      state.activeIndexByDepth = [];
    }),
    setActiveIndex: vi.fn(({ depth, index }) => {
      if (state.openIndexPath[depth] !== index) {
        state.openIndexPath = state.openIndexPath.slice(0, depth);
      }
      state.activeIndexByDepth = state.activeIndexByDepth.slice(0, depth + 1);
      state.activeIndexByDepth[depth] = index;
    }),
    openSubmenu: vi.fn(({ depth, index, childActiveIndex }) => {
      state.openIndexPath = state.openIndexPath.slice(0, depth);
      state.openIndexPath[depth] = index;
      state.activeIndexByDepth[depth] = index;
      state.activeIndexByDepth[depth + 1] = childActiveIndex;
    }),
    closeSubmenusFromDepth: vi.fn(({ depth }) => {
      state.openIndexPath = state.openIndexPath.slice(0, depth);
      state.activeIndexByDepth = state.activeIndexByDepth.slice(0, depth + 1);
    }),
  };
};

const createItemTarget = (indexPath) => {
  const target = document.createElement("button");
  target.dataset.indexPath = indexPath.join(".");
  target.dataset.depth = `${indexPath.length - 1}`;
  target.dataset.index = `${indexPath[indexPath.length - 1]}`;
  target.click = vi.fn();
  return target;
};

describe("rtgl-dropdown-menu handlers", () => {
  it("re-renders when items are replaced", () => {
    const render = vi.fn();

    handleOnUpdate(
      {
        render,
        refs: {},
      },
      {
        oldProps: {
          items: [
            { id: "copy", label: "Copy" },
            { id: "paste", label: "Paste" },
          ],
          open: true,
        },
        newProps: {
          items: [
            { id: "copy", label: "Copy" },
            { id: "paste", label: "Paste" },
            { id: "rename", label: "Rename" },
            { id: "delete", label: "Delete" },
          ],
          open: true,
        },
      },
    );

    expect(render).toHaveBeenCalledTimes(1);
  });

  it("refreshes open popover content after items are replaced", () => {
    const render = vi.fn();
    const refreshContent = vi.fn();

    handleOnUpdate(
      {
        render,
        refs: {
          popover: {
            refreshContent,
          },
        },
      },
      {
        oldProps: {
          items: [
            { id: "copy", label: "Copy" },
            { id: "paste", label: "Paste" },
          ],
          open: true,
        },
        newProps: {
          items: [
            { id: "copy", label: "Copy" },
            { id: "paste", label: "Paste" },
            { id: "rename", label: "Rename" },
            { id: "delete", label: "Delete" },
          ],
          open: true,
        },
      },
    );

    expect(render).toHaveBeenCalledTimes(1);
    expect(refreshContent).toHaveBeenCalledTimes(1);
    expect(render.mock.invocationCallOrder[0]).toBeLessThan(
      refreshContent.mock.invocationCallOrder[0],
    );
  });

  it("does not refresh popover content when the menu is closed", () => {
    const render = vi.fn();
    const refreshContent = vi.fn();

    handleOnUpdate(
      {
        render,
        refs: {
          popover: {
            refreshContent,
          },
        },
      },
      {
        oldProps: {
          items: [
            { id: "copy", label: "Copy" },
          ],
          open: false,
        },
        newProps: {
          items: [
            { id: "copy", label: "Copy" },
            { id: "paste", label: "Paste" },
          ],
          open: false,
        },
      },
    );

    expect(render).toHaveBeenCalledTimes(1);
    expect(refreshContent).not.toHaveBeenCalled();
  });

  it("opens a submenu trigger instead of dispatching or following its href", () => {
    vi.useFakeTimers();
    const store = createStore();
    const dispatchEvent = vi.fn();
    const render = vi.fn();
    const currentTarget = createItemTarget([1]);
    const preventDefault = vi.fn();

    handleClickMenuItem(
      {
        dispatchEvent,
        props: {
          items: [
            { id: "copy", label: "Copy" },
            {
              id: "export",
              label: "Export",
              href: "/ignored",
              items: [{ id: "png", label: "PNG" }],
            },
          ],
        },
        refs: {},
        render,
        store,
      },
      {
        _event: {
          currentTarget,
          pointerType: "mouse",
          preventDefault,
          type: "click",
        },
      },
    );

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(store.openSubmenu).toHaveBeenCalledWith({
      depth: 0,
      index: 1,
      childActiveIndex: 0,
    });
    expect(dispatchEvent).not.toHaveBeenCalled();
    expect(render).toHaveBeenCalledTimes(1);
  });

  it("dispatches local index and full indexPath for a nested leaf", () => {
    const store = createStore();
    const dispatchEvent = vi.fn();
    const currentTarget = createItemTarget([1, 2, 0]);
    const leaf = { id: "png", label: "PNG", path: "/export/png" };
    const preventDefault = vi.fn();

    handleClickMenuItem(
      {
        dispatchEvent,
        props: {
          items: [
            { label: "Other" },
            {
              label: "Export",
              items: [
                { label: "Simple" },
                { label: "Other" },
                { label: "Advanced", items: [leaf] },
              ],
            },
          ],
        },
        store,
      },
      {
        _event: {
          currentTarget,
          preventDefault,
          type: "click",
        },
      },
    );

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    expect(dispatchEvent.mock.calls[0][0].detail).toMatchObject({
      index: 0,
      indexPath: [1, 2, 0],
      item: leaf,
      id: "png",
      path: "/export/png",
      trigger: "click",
    });
  });

  describe("Enter and Space on a row", () => {
    const press = (item, tagName, eventProps) => {
      const deps = {
        dispatchEvent: vi.fn(),
        props: { items: [item] },
        refs: {},
        render: vi.fn(),
        store: createStore(),
      };
      const currentTarget = document.createElement(tagName);
      currentTarget.dataset.indexPath = "0";
      currentTarget.click = vi.fn();
      const preventDefault = vi.fn();
      handleMenuItemKeyDown(deps, {
        _event: { currentTarget, preventDefault, repeat: false, type: "keydown", ...eventProps },
      });
      return {
        clicks: currentTarget.click.mock.calls.length,
        prevented: preventDefault.mock.calls.length > 0,
        emitted: deps.dispatchEvent.mock.calls.length,
        submenus: deps.store.openSubmenu.mock.calls.length,
      };
    };
    const link = { label: "Docs", href: "/docs" };
    const plain = { label: "Copy" };
    const trigger = { label: "More", items: [plain] };

    it("leaves Enter on a link to the browser, with or without modifier keys", () => {
      for (const modifier of [{}, { metaKey: true }, { ctrlKey: true }, { shiftKey: true }]) {
        expect(press(link, "a", { key: "Enter", ...modifier })).toEqual({
          clicks: 0, prevented: false, emitted: 0, submenus: 0,
        });
      }
    });

    it("clicks a link on Space, and a plain row on both keys", () => {
      const clicked = { clicks: 1, prevented: true, emitted: 0, submenus: 0 };
      expect(press(link, "a", { key: " " })).toEqual(clicked);
      expect(press(plain, "rtgl-view", { key: "Enter" })).toEqual(clicked);
      expect(press(plain, "rtgl-view", { key: " " })).toEqual(clicked);
    });

    it("clicks a row that is not drawn as a link although it has an href", () => {
      const item = { label: "Docs", href: new URL("https://example.com/docs") };
      expect(press(item, "rtgl-view", { key: "Enter" })).toEqual({
        clicks: 1, prevented: true, emitted: 0, submenus: 0,
      });
    });

    it("does nothing while a key is held, or on a disabled row", () => {
      const nothing = { clicks: 0, prevented: true, emitted: 0, submenus: 0 };
      for (const key of ["Enter", " "]) {
        expect(press(link, "a", { key, repeat: true })).toEqual(nothing);
        expect(press(plain, "rtgl-view", { key, repeat: true })).toEqual(nothing);
        expect(press(trigger, "rtgl-view", { key, repeat: true })).toEqual(nothing);
        expect(press({ ...link, disabled: true }, "rtgl-view", { key })).toEqual(nothing);
      }
      expect(press(trigger, "rtgl-view", { key: "Enter" }).submenus).toBe(1);
    });
  });

  it("uses the logical forward arrow to open and focus a child", async () => {
    vi.useFakeTimers();
    const store = createStore();
    const render = vi.fn();
    const parent = createItemTarget([0]);
    const child = document.createElement("button");
    child.focus = vi.fn();
    const preventDefault = vi.fn();
    // The menu reads its direction from the popover's computed style; `dir` is
    // not a schema prop, so fe's props proxy never passes it through.
    const popover = document.createElement("div");
    popover.style.direction = "rtl";
    document.body.append(popover);
    onTestFinished(() => popover.remove());

    handleMenuItemKeyDown(
      {
        dispatchEvent: vi.fn(),
        props: {
          items: [
            {
              label: "Export",
              items: [{ label: "PNG" }],
            },
          ],
        },
        refs: {
          optionD1I0: child,
          popover,
        },
        render,
        store,
      },
      {
        _event: {
          currentTarget: parent,
          key: "ArrowLeft",
          preventDefault,
        },
      },
    );

    await vi.runAllTimersAsync();
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(store.openSubmenu).toHaveBeenCalled();
    expect(child.focus).toHaveBeenCalledTimes(1);
  });

  it("focuses the first menu item once after the popover is positioned", async () => {
    vi.useFakeTimers();
    const store = createStore();
    const disabledItem = document.createElement("button");
    disabledItem.focus = vi.fn();
    const deps = {
      props: {
        open: true,
        items: [
          { type: "section", label: "Actions" },
          { label: "Unavailable", disabled: true },
          { label: "Available" },
        ],
      },
      refs: {
        popover: { isConnected: true },
        optionD0I1: disabledItem,
      },
      render: vi.fn(),
      store,
    };

    handlePopoverPositioned(deps);
    handlePopoverPositioned(deps);
    await vi.runAllTimersAsync();

    expect(store.setActiveIndex).toHaveBeenCalledTimes(1);
    expect(store.setActiveIndex).toHaveBeenCalledWith({ depth: 0, index: 1 });
    expect(disabledItem.focus).toHaveBeenCalledTimes(1);
  });

  it("moves roving focus to the item under the mouse", async () => {
    vi.useFakeTimers();
    const store = createStore();
    const hoveredItem = createItemTarget([1]);
    hoveredItem.focus = vi.fn();
    const deps = {
      props: {
        open: true,
        items: [
          { label: "Copy" },
          { label: "Paste" },
        ],
      },
      refs: {
        popover: { isConnected: true },
        optionD0I1: hoveredItem,
      },
      render: vi.fn(),
      store,
    };

    handleMenuItemPointerEnter(deps, {
      _event: {
        currentTarget: hoveredItem,
        pointerType: "mouse",
        clientX: 20,
        clientY: 20,
      },
    });
    await vi.runAllTimersAsync();

    expect(store.setActiveIndex).toHaveBeenCalledWith({ depth: 0, index: 1 });
    expect(hoveredItem.focus).toHaveBeenCalledTimes(1);
  });

  it("hides an open submenu while its trigger is outside the owning scrollport", async () => {
    vi.useFakeTimers();
    const store = createStore();
    store.state.openIndexPath = [0];
    const popover = document.createElement("div");
    const scrollport = document.createElement("div");
    const trigger = createItemTarget([0]);
    const panel = document.createElement("div");
    let triggerTop = 140;
    Object.defineProperty(popover, "content", { value: scrollport });
    popover.append(scrollport);
    document.body.append(popover);

    scrollport.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 200,
      bottom: 100,
      width: 200,
      height: 100,
    });
    trigger.getBoundingClientRect = () => ({
      left: 20,
      top: triggerTop,
      right: 120,
      bottom: triggerTop + 30,
      width: 100,
      height: 30,
    });
    panel.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 120,
      bottom: 100,
      width: 120,
      height: 100,
    });
    panel.dataset.positioned = "true";

    const deps = {
      props: { open: true },
      refs: {
        popover,
        optionD0I0: trigger,
        menuPanelD1: panel,
      },
      store,
    };

    handleMenuPanelScroll(deps);
    await vi.runAllTimersAsync();
    expect(panel.dataset.positioned).toBeUndefined();

    triggerTop = 40;
    handleMenuPanelScroll(deps);
    await vi.runAllTimersAsync();
    expect(panel.dataset.positioned).toBe("true");
    popover.remove();
  });

  it("closes the deepest submenu on Escape before closing the root", async () => {
    vi.useFakeTimers();
    const store = createStore();
    store.state.openIndexPath = [0];
    store.state.activeIndexByDepth = [0, 0];
    const child = createItemTarget([0, 0]);
    const parent = createItemTarget([0]);
    parent.focus = vi.fn();
    const dispatchEvent = vi.fn();
    const deps = {
      dispatchEvent,
      props: {
        open: true,
        items: [
          {
            label: "Export",
            items: [{ label: "PNG" }],
          },
        ],
      },
      refs: {
        optionD0I0: parent,
      },
      render: vi.fn(),
      store,
    };
    const firstEvent = {
      currentTarget: child,
      key: "Escape",
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    };

    handleMenuItemKeyDown(deps, { _event: firstEvent });
    await vi.runAllTimersAsync();

    expect(store.state.openIndexPath).toEqual([]);
    expect(parent.focus).toHaveBeenCalledTimes(1);
    expect(dispatchEvent).not.toHaveBeenCalled();

    handleMenuItemKeyDown(deps, {
      _event: {
        currentTarget: parent,
        key: "Escape",
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
      },
    });
    expect(dispatchEvent.mock.calls[0][0].type).toBe("close");
  });

  it("closes a sibling submenu when keyboard focus moves away from its trigger", async () => {
    vi.useFakeTimers();
    const store = createStore();
    store.state.openIndexPath = [0];
    store.state.activeIndexByDepth = [0, 0];
    const parent = createItemTarget([0]);
    const sibling = document.createElement("button");
    sibling.focus = vi.fn();

    handleMenuItemKeyDown(
      {
        dispatchEvent: vi.fn(),
        props: {
          open: true,
          items: [
            { label: "Export", items: [{ label: "PNG" }] },
            { label: "Print" },
          ],
        },
        refs: {
          optionD0I1: sibling,
        },
        render: vi.fn(),
        store,
      },
      {
        _event: {
          currentTarget: parent,
          key: "ArrowDown",
          preventDefault: vi.fn(),
        },
      },
    );
    await vi.runAllTimersAsync();

    expect(store.state.openIndexPath).toEqual([]);
    expect(sibling.focus).toHaveBeenCalledTimes(1);
  });

  it("cancels a delayed hover open when the controlled menu closes", async () => {
    vi.useFakeTimers();
    const store = createStore();
    const props = {
      open: true,
      items: [
        { label: "Export", items: [{ label: "PNG" }] },
      ],
    };
    const deps = {
      props,
      refs: {
        popover: { isConnected: true },
      },
      render: vi.fn(),
      store,
    };

    handleMenuItemPointerEnter(deps, {
      _event: {
        currentTarget: createItemTarget([0]),
        pointerType: "mouse",
        clientX: 20,
        clientY: 20,
      },
    });

    props.open = false;
    handleOnUpdate(deps, {
      oldProps: { open: true, items: props.items },
      newProps: { open: false, items: props.items },
    });
    await vi.runAllTimersAsync();

    expect(store.openSubmenu).not.toHaveBeenCalled();
    expect(store.state.openIndexPath).toEqual([]);
  });

  it("cancels delayed submenu work when the component disconnects", async () => {
    vi.useFakeTimers();
    const store = createStore();
    const deps = {
      props: {
        open: true,
        items: [
          { label: "Export", items: [{ label: "PNG" }] },
        ],
      },
      refs: {
        popover: { isConnected: true },
      },
      render: vi.fn(),
      store,
    };
    const cleanup = handleBeforeMount(deps);

    handleMenuItemPointerEnter(deps, {
      _event: {
        currentTarget: createItemTarget([0]),
        pointerType: "mouse",
        clientX: 20,
        clientY: 20,
      },
    });
    cleanup();
    await vi.runAllTimersAsync();

    expect(store.openSubmenu).not.toHaveBeenCalled();
    expect(store.state.openIndexPath).toEqual([]);
  });

  it("restores the parent trigger when pointer-close removes focused submenu content", async () => {
    vi.useFakeTimers();
    const store = createStore();
    store.state.openIndexPath = [0];
    store.state.activeIndexByDepth = [0, 0];
    const host = document.createElement("div");
    const root = host.attachShadow({ mode: "open" });
    const popover = document.createElement("div");
    const parentTrigger = createItemTarget([0]);
    const childPanel = document.createElement("div");
    const childItem = createItemTarget([0, 0]);
    childPanel.dataset.depth = "1";
    childPanel.append(childItem);
    root.append(popover, parentTrigger, childPanel);
    document.body.append(host);
    const parentFocus = vi.spyOn(parentTrigger, "focus");
    childItem.focus();

    const deps = {
      props: {
        open: true,
        items: [{
          label: "Export",
          items: [{ label: "PNG" }],
        }],
      },
      refs: {
        popover,
        optionD0I0: parentTrigger,
      },
      render: vi.fn(),
      store,
    };

    handleMenuPanelPointerLeave(deps, {
      _event: {
        currentTarget: childPanel,
        relatedTarget: null,
        pointerType: "mouse",
      },
    });
    await vi.runAllTimersAsync();

    expect(store.state.openIndexPath).toEqual([]);
    expect(parentFocus).toHaveBeenCalledTimes(1);
    host.remove();
  });

  it("cancels a pending ancestor close when a descendant panel is entered", async () => {
    vi.useFakeTimers();
    const store = createStore();
    store.state.openIndexPath = [0, 0];
    const parentTrigger = document.createElement("button");
    const leavingPanel = document.createElement("div");
    leavingPanel.dataset.depth = "1";
    const descendantPanel = document.createElement("div");
    descendantPanel.dataset.depth = "2";
    const deps = {
      props: { open: true },
      refs: {
        popover: { isConnected: true },
        optionD0I0: parentTrigger,
      },
      render: vi.fn(),
      store,
    };

    handleMenuPanelPointerLeave(deps, {
      _event: {
        currentTarget: leavingPanel,
        relatedTarget: null,
        pointerType: "mouse",
      },
    });
    handleMenuPanelPointerEnter(deps, {
      _event: {
        currentTarget: descendantPanel,
        pointerType: "mouse",
      },
    });
    await vi.runAllTimersAsync();

    expect(store.closeSubmenusFromDepth).not.toHaveBeenCalled();
    expect(store.state.openIndexPath).toEqual([0, 0]);
  });

  it("keeps the shallower close when pointer grace is abandoned", () => {
    vi.useFakeTimers();
    const store = createStore();
    store.state.openIndexPath = [0, 0];
    const parentTrigger = createItemTarget([0]);
    const childTrigger = createItemTarget([0, 0]);
    const leavingPanel = document.createElement("div");
    const childPanel = document.createElement("div");
    leavingPanel.dataset.depth = "1";
    childPanel.dataset.side = "right";
    childTrigger.getBoundingClientRect = () => ({
      left: 20,
      top: 20,
      right: 120,
      bottom: 50,
      width: 100,
      height: 30,
    });
    childPanel.getBoundingClientRect = () => ({
      left: 125,
      top: 15,
      right: 245,
      bottom: 150,
      width: 120,
      height: 135,
    });
    const deps = {
      props: {
        open: true,
        items: [{
          label: "Export",
          items: [{
            label: "Advanced",
            items: [{ label: "PDF" }],
          }],
        }],
      },
      refs: {
        popover: { isConnected: true },
        optionD0I0: parentTrigger,
        menuPanelD2: childPanel,
      },
      render: vi.fn(),
      store,
    };

    handleMenuPanelPointerLeave(deps, {
      _event: {
        currentTarget: leavingPanel,
        relatedTarget: null,
        pointerType: "mouse",
      },
    });
    handleMenuItemPointerLeave(deps, {
      _event: {
        currentTarget: childTrigger,
        relatedTarget: null,
        pointerType: "mouse",
        clientX: 120,
        clientY: 45,
      },
    });
    handleDocumentPointerMove(deps, {
      _event: {
        clientX: 500,
        clientY: 500,
      },
    });

    expect(store.closeSubmenusFromDepth).toHaveBeenCalledTimes(1);
    expect(store.closeSubmenusFromDepth).toHaveBeenCalledWith({ depth: 0 });
    expect(store.state.openIndexPath).toEqual([]);
  });
});
