import { useBrushDragging } from "../contexts/CrossFilterContext.js";

const widgetNames = {
    "checkbox-group": "Checkbox",
    "radio-group": "Radio Group",
    select: "Single Select Dropdown",
    multiselect: "Multi Select Dropdown",
    "input-text": "Input Text",
    "single-slider": "Single Slider",
    "range-slider": "Range Slider",
    "super-provenance": "SuperProvenance",
};

export default function SelectionNotice({ id, state, widget }) {
    const dragging = useBrushDragging();
    if ((widget && dragging) || (state !== "empty" && state !== "outside")) return null;
    const name = widgetNames[widget];
    const message = state === "outside" ? "Selected interactions are outside the current view"
        : name ? `No ${name} interactions in the selected range` : "No interactions in selected range";
    return <div role="status" data-provenance-empty-selection={id}>{message}</div>;
}
