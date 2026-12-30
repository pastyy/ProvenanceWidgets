import { selectionTimelineColor } from "../../barAppearance.js";
import { selectionBinConfig } from "../strategies/binning/config.js";
import { selectionHistory } from "../strategies/binning/selection.js";

export function temporalBinningPolicy(scalability, mode) {
    const config = selectionBinConfig(scalability, mode);
    return { config, retainBoundarySelection: !config };
}

export function inputTextBinning({ entries, mode, config, linkedPoints, extent, zoomRange, zoomTimeRange }) {
    const records = entries.map(([, [record]]) => ({
        ...record,
        timestamp: new Date(record.time).toJSON(),
        kind: record.kind ?? (record.sequenceIndex > 0 ? "interaction" : "baseline"),
    }));
    const selected = linkedPoints && new Set(linkedPoints.map(({ position }) => records[position]));
    const range = mode === "time"
        ? extent && zoomTimeRange?.map(time => (time - extent[0]) / 1000)
        : zoomRange?.map((position, endpoint) => records.slice(0, position + endpoint)
            .filter(record => record.kind === "interaction").length);
    const history = selectionHistory(records, mode, config,
        selected ? record => selected.has(record) : undefined,
        { ...(mode === "time" && extent && { startTime: extent[0], endTime: extent[1] }), range });
    if (history) {
        const span = Math.max(1, records.filter(record => record.kind === "interaction").length - 1);
        history.colorFor = item => selectionTimelineColor((item.index - 1) / span);
    }
    return history;
}
