// Reads how the browser itself exposes one element to assistive technology,
// from its accessibility tree instead of from the element's attributes.

// Returns a function that takes a page expression for an element, such as
// `document.querySelector("button")`, and resolves to its accessibility node.
export const createAccessibilityReader = async (page, engineName) => {
  if (engineName === "chromium") {
    const session = await page.context().newCDPSession(page);
    return async (expression) => {
      const { result } = await session.send("Runtime.evaluate", { expression });
      const { nodes } = await session.send("Accessibility.getPartialAXTree", {
        objectId: result.objectId,
        fetchRelatives: false,
      });
      const [node] = nodes;
      const property = (name) =>
        node.properties?.find((item) => item.name === name)?.value.value;
      return {
        ignored: node.ignored,
        role: node.role?.value,
        name: node.name?.value ?? "",
        live: property("live") ?? "off",
        atomic: property("atomic") ?? false,
        disabled: property("disabled") ?? false,
      };
    };
  }
  // Playwright has no public way to reach WebKit's inspector protocol, so this
  // uses the session behind the page. The Playwright version is pinned.
  const session = page._connection.toImpl(page).delegate._session;
  return async (expression) => {
    const { result } = await session.send("Runtime.evaluate", { expression });
    await session.send("DOM.getDocument");
    const { nodeId } = await session.send("DOM.requestNode", {
      objectId: result.objectId,
    });
    const { properties } = await session.send(
      "DOM.getAccessibilityPropertiesForNode",
      { nodeId },
    );
    return {
      ignored: Boolean(properties.ignored || properties.hidden),
      role: properties.role,
      name: properties.label ?? "",
      live: properties.liveRegionStatus ?? "off",
      atomic: properties.liveRegionAtomic ?? false,
      disabled: properties.disabled ?? false,
    };
  };
};
