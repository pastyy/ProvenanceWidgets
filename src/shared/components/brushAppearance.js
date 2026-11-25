export const BRUSH_ACCENT = "#17a2b8";

/** Shared selection styling for a rectangle and its derived detail chart. */
export const rectZoomStyle = {
    backgroundColor: "rgba(113, 231, 251, 0.12)",
    // An inset border preserves the plot's coordinate system and dimensions.
    boxShadow: `inset 0 0 0 2px ${BRUSH_ACCENT}`,
};
export { rectZoomStyle as rectangleZoomStyle };

/** Shared D3 brush colors and direction-aware cursors. */
export function styleZoomBrush(group, direction) {
    const axisCursor = direction === "x" ? "ew-resize" : "ns-resize";
    group.selectAll(".overlay")
        .attr("fill", "rgba(113, 231, 251, 0.06)")
        .style("cursor", axisCursor);
    group.selectAll(".selection")
        .attr("fill", "#71e7fb").attr("fill-opacity", 0.24)
        .attr("stroke", BRUSH_ACCENT).attr("stroke-width", 1.5)
        .style("cursor", "move");
    group.selectAll(".handle")
        .attr("fill", BRUSH_ACCENT).attr("fill-opacity", 0.8)
        .style("cursor", axisCursor);
}
