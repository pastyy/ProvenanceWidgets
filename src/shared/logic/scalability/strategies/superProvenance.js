import { resolveScalability, strategyConfig, hasStrategy } from "../composite.js";
import {
    buildSuperAggregateBoxes,
    getSuperInteractionRecords,
} from "../../superProvenanceData.js";
import { clipConfig } from "./clipping/config.js";
import { clipPeriod, } from "./clipping/period.js";
import { clipNotice } from "./clipping/notice.js";
import { smoothConfig } from "./smoothing/config.js";
import { shouldSmooth } from "./smoothing/trigger.js";
export function resolveSuperAggregateView({
    superProvenance,
    scalability,
    getColor,
    width = 400,
}) {
    const widgetIds = Array.from(superProvenance?.registeredWidgets?.keys() ?? []);
    const records = getSuperInteractionRecords(superProvenance);
    scalability = resolveScalability(scalability, records);
    const clippingConfig = clipConfig(scalability, {
        view: "aggregate_view",
        width,
    });
    const clipping = clipPeriod({ records, config: clippingConfig });
    const visibleRecords = clipping.boundary > 0
        ? records.slice(clipping.cutoff + 1)
        : records;
    const interactionCounts = new Map(widgetIds.map(widgetId => [widgetId, 0]));
    const lastInteractionTimes = new Map(widgetIds.map(widgetId => [widgetId, null]));

    visibleRecords.forEach(({ widgetId, timestamp }) => {
        interactionCounts.set(widgetId, (interactionCounts.get(widgetId) ?? 0) + 1);
        const time = timestamp ? new Date(timestamp) : null;
        if (time && !Number.isNaN(time.getTime())) lastInteractionTimes.set(widgetId, time);
    });

    return {
        boxes: buildSuperAggregateBoxes({
            superProvenance,
            getColor,
            width,
            interactionCounts,
            lastInteractionTimes,
        }),
        clipping,
        clippingNotice: clipNotice([clipping]),
    };
}

export function resolveSuperTemporalView({ interactions = [], scalability, width = 0 }) {
    const records = interactions.map(interaction => ({
        timestamp: interaction.time,
        kind: "interaction",
    }));
    scalability = resolveScalability(scalability, records);
    const config = clipConfig(scalability, { view: "temporal_view", width });
    const clipping = clipPeriod({ records, config });
    const visibleInteractions = clipping.boundary > 0
        ? interactions.slice(clipping.cutoff + 1)
        : interactions;
    return {
        interactions: visibleInteractions,
        clipping,
        clippingNotice: clipNotice([clipping]),
    };
}

export function resolveSuperTemporalSmoothing({
    interactions = [],
    widgetIds = [],
    scalability,
}) {
    scalability = resolveScalability(scalability, interactions.map(interaction => ({ ...interaction, kind: "interaction" })));
    const config = smoothConfig(scalability, "temporal_view");
    const radius = strategyConfig(scalability, "temporal_view", "smoothing")?.smoothing_options?.blur_radius;
    const blurRadius = Number.isFinite(radius) ? Math.max(0, radius) : 1.2;
    const records = interactions.map(interaction => ({
        kind: "interaction",
        timestamp: interaction.time,
    }));
    const active = hasStrategy(scalability, "temporal_view", "smoothing") &&
        shouldSmooth(records, config.trigger);
    const tracks = new Map(widgetIds.map(widgetId => [widgetId, []]));
    if (active) {
        interactions.forEach((interaction, index) => {
            tracks.get(interaction.widgetId)?.push({
                key: index,
                left: index / interactions.length * 100,
                width: 100 / interactions.length,
                color: interaction.color,
            });
        });
    }
    return { active, blurRadius, tracks };
}
