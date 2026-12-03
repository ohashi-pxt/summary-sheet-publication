export function createSingleSelectDropdown({
  container,
  items,
  value,
  onChange,
  disabled = false,
  triggerButton = null,
  actionMode = false,
}) {
  if (triggerButton && !actionMode) {
    throw new Error("A custom trigger requires actionMode.");
  }

  container.replaceChildren();

  const root = document.createElement("div");
  root.className = "single-select-dropdown";

  root.classList.toggle("is-action-menu", actionMode);

  const toggle = triggerButton ?? document.createElement("button");

  toggle.type = "button";

  // Preserve the original appearance of a custom icon.
  if (!triggerButton) {
    toggle.className = "single-select-dropdown-toggle";
  }

  toggle.setAttribute("aria-expanded", "false");

  const menu = document.createElement("div");
  menu.className = "single-select-dropdown-menu";
  menu.hidden = true;

  const optionButtons = [];

  let destroyed = false;
  let isDisabled = Boolean(disabled);

  // --------------------------------------------------
  // Dropdown direction
  // --------------------------------------------------

  function updateMenuDirection() {
    menu.hidden = false;
    menu.style.visibility = "hidden";

    root.classList.remove("is-dropup");

    const toggleRect = toggle.getBoundingClientRect();

    const menuRect = menu.getBoundingClientRect();

    const gap = 8;

    const spaceBelow = window.innerHeight - toggleRect.bottom - gap;

    const spaceAbove = toggleRect.top - gap;

    const shouldOpenUp =
      menuRect.height > spaceBelow && spaceAbove > spaceBelow;

    root.classList.toggle("is-dropup", shouldOpenUp);

    menu.style.visibility = "";
  }

  // --------------------------------------------------
  // Open / Close
  // --------------------------------------------------

  function handleOutsideClick(event) {
    if (root.contains(event.target)) {
      return;
    }

    setOpen(false);
  }

  function setOpen(isOpen) {
    if (destroyed || (isOpen && isDisabled)) {
      return;
    }

    document.removeEventListener("click", handleOutsideClick);

    if (isOpen) {
      updateMenuDirection();

      document.addEventListener("click", handleOutsideClick);
    }

    menu.hidden = !isOpen;

    toggle.setAttribute("aria-expanded", String(isOpen));
  }

  // --------------------------------------------------
  // Selected value
  // --------------------------------------------------

  function updateSelectedItem(selectedValue) {
    for (const option of optionButtons) {
      option.classList.toggle(
        "is-selected",
        !actionMode && option.dataset.value === selectedValue,
      );
    }
  }

  function renderToggle(selectedValue) {
    // Action menus keep the same trigger button.
    if (actionMode) {
      return;
    }

    const selectedItem = items.find((item) => item.value === selectedValue);

    toggle.replaceChildren();

    const label = document.createElement("span");
    label.className = "single-select-dropdown-label";

    label.textContent = selectedItem?.label ?? "Select";

    toggle.append(label, createChevron());

    updateSelectedItem(selectedValue);
  }

  // --------------------------------------------------
  // Options
  // --------------------------------------------------

  items.forEach((item) => {
    const option = document.createElement("button");

    option.type = "button";
    option.className = "single-select-dropdown-item";

    option.dataset.value = item.value;
    option.textContent = item.label;
    option.title = item.label;

    option.addEventListener("click", () => {
      if (isDisabled || destroyed || option.hidden) {
        return;
      }

      if (!actionMode) {
        renderToggle(item.value);
      }

      setOpen(false);

      if (actionMode) {
        toggle.focus();
      }

      onChange?.(item.value);
    });

    optionButtons.push(option);
    menu.append(option);
  });

  // --------------------------------------------------
  // Events
  // --------------------------------------------------

  function handleToggleClick() {
    if (!isDisabled && !destroyed) {
      setOpen(menu.hidden);
    }
  }

  function handleKeydown(event) {
    if (event.key !== "Escape") {
      return;
    }

    if (menu.hidden) {
      return;
    }

    event.preventDefault();

    setOpen(false);
    toggle.focus();
  }

  toggle.addEventListener("click", handleToggleClick);

  root.addEventListener("keydown", handleKeydown);

  // --------------------------------------------------
  // Disabled state
  // --------------------------------------------------

  function setDisabled(nextDisabled) {
    if (destroyed) {
      return;
    }

    isDisabled = Boolean(nextDisabled);

    if (isDisabled) {
      setOpen(false);
    }

    root.classList.toggle("is-disabled", isDisabled);

    toggle.disabled = isDisabled;

    for (const option of optionButtons) {
      option.disabled = isDisabled || option.hidden;
    }
  }

  function setVisibleValues(values) {
    if (destroyed) {
      return;
    }

    if (!actionMode) {
      throw new Error("Visibility control requires actionMode.");
    }

    const visibleValues = new Set(values);

    for (const option of optionButtons) {
      option.hidden = !visibleValues.has(option.dataset.value);

      option.disabled = isDisabled || option.hidden;
    }
  }

  // --------------------------------------------------
  // Initialize
  // --------------------------------------------------

  renderToggle(value);

  root.append(toggle, menu);
  container.append(root);

  setDisabled(disabled);

  return {
    setDisabled,

    setVisibleValues,

    destroy() {
      setOpen(false);

      destroyed = true;

      toggle.removeEventListener("click", handleToggleClick);

      root.removeEventListener("keydown", handleKeydown);
    },
  };
}

function createChevron() {
  const icon = document.createElement("i");

  icon.className = "bi bi-chevron-down";

  icon.setAttribute("aria-hidden", "true");

  return icon;
}
