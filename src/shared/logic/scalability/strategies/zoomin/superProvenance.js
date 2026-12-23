import { resolveScalability } from "../../composite.js";
import { timeZoomConfig } from "./config.js";
import { showTimeZoom } from "./visibility.js";
import { timeZoomRange } from "./autoZoom.js";
import { normalizeSelectionBrushRange as normRange } from "../../../selectionTimeline.js";

export const superTimeZoom = ({
    interactions = [], scalability, temporalBrush = true,
} = {}) => {
    scalability = resolveScalability(scalability, interactions.map(interaction => ({ ...interaction, kind: "interaction" })));
    const config = timeZoomConfig(scalability);
    const entries = interactions.map((interaction, index) => [index, [interaction]]);
    const enabled = config.enabled && config.modes.includes("interactions") && temporalBrush;
    return {
        config,
        entries,
        enabled,
        visible: enabled && entries.length > 1 && showTimeZoom({
            entries, visibility: config.visibility, trigger: config.trigger,
        }),
    };
};

export const superZoomRange = (entries = [], trigger = {}) => {
    const range = timeZoomRange(entries, trigger);
    return range
        ? [range[0] / entries.length * 100, (range[1] + 1) / entries.length * 100]
        : [0, 100];
};

export const superTimeBars = (interactions = [], range = [0, 100]) => {
    const [low, high] = normRange(range);
    const [start, end] = high > low ? [low, high] : [0, 100];
    const span = end - start;
    const cellWidth = 100 / interactions.length;
    return interactions.flatMap((interaction, sequenceIndex) => {
        const left = Math.max(start, sequenceIndex * cellWidth);
        const right = Math.min(end, (sequenceIndex + 1) * cellWidth);
        if (right - left <= Number.EPSILON * 100) return [];
        return [{
            interaction,
            sequenceIndex,
            left: (left - start) / span * 100,
            width: (right - left) / span * 100,
        }];
    });
};
