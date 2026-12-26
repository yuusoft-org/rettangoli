export const handleClickHeader = (deps, payload) => {
  const { store, render } = deps;
  store.toggleOpen({});
  render();
};

export const handleKeyDownHeader = (deps, payload) => {
  const event = payload._event;
  if (event.key !== "Enter" && event.key !== " ") {
    return;
  }

  // Also for a held key: Space would scroll the page.
  event.preventDefault();
  if (!event.repeat) {
    handleClickHeader(deps, payload);
  }
};
