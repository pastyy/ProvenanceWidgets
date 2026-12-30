// Keep the PrimeReact overlay below the field when a scrollable list fits.
export function preferBelow(dropdown) {
    const panel = dropdown?.getOverlay?.();
    const field = dropdown?.getElement?.();
    const list = panel?.querySelector(".p-dropdown-items-wrapper, .p-multiselect-items-wrapper");
    if (!list || !field) return;
    const bottom = field.getBoundingClientRect().bottom;
    const bounds = panel.getBoundingClientRect();
    if (bounds.top >= bottom - 1) return;
    const available = window.innerHeight - bottom - 8 - (panel.offsetHeight - list.offsetHeight);
    if (available < 40) return;
    list.style.maxHeight = Math.min(list.offsetHeight, available) + "px";
    panel.style.top = panel.offsetTop + bottom - bounds.top + 2 + "px";
    panel.style.transformOrigin = "top";
}
