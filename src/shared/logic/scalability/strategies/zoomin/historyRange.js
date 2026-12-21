import { normalizeSelectionBrushRange as normRange } from "../../../selectionTimeline.js";

export function rebaseHistoricalZoomRange(value, previousEnd, end) {
    const range = normRange(value);
    if (range[1] === 100 || !Number.isFinite(previousEnd) || previousEnd <= 0 ||
        !Number.isFinite(end) || end <= 0) return range;
    return normRange(range.map(percent => percent * previousEnd / end));
}
