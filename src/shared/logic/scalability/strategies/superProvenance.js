import { resolveScalability, strategyConfig, hasStrategy, isCompositeView } from "../composite.js";
import {
    buildSuperAggregateBoxes,
    getSuperInteractionRecords,
} from "../../superProvenanceData.js";
import { clipConfig } from "./clipping/config.js";
import { clipPeriod, } from "./clipping/period.js";
import { clipNotice } from "./clipping/notice.js";
import { smoothConfig } from "./smoothing/config.js";
import { shouldSmooth } from "./smoothing/trigger.js";
import { smoothSavgol } from "./smoothing/savgol.js";
import { smoothGaussian } from "./smoothing/gaussian.js";
import { smoothBspline } from "./smoothing/bspline.js";

const smoothingMethods = {
    savgol: smoothSavgol,
    gaussian: smoothGaussian,
    bspline: smoothBspline,
};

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

    const smoothing = smoothConfig(scalability, "aggregate_view");
    const smoothed = !isCompositeView(scalability, "aggregate_view") && smoothing.enabled && shouldSmooth(records, smoothing.trigger);
    const displayCounts = new Map(interactionCounts);
    const activeWidgetIds = widgetIds
        .filter(widgetId => interactionCounts.get(widgetId) > 0)
        .sort((left, right) => {
            const leftTime = lastInteractionTimes.get(left)?.getTime();
            const rightTime = lastInteractionTimes.get(right)?.getTime();
            if (leftTime === undefined && rightTime === undefined) return 0;
            if (leftTime === undefined) return -1;
            if (rightTime === undefined) return 1;
            return leftTime - rightTime;
        });
    if (smoothed && activeWidgetIds.length > 1) {
        const samples = activeWidgetIds.map((widgetId, index) => ({
            value: index,
            count: interactionCounts.get(widgetId) ?? 0,
        }));
        const smooth = smoothingMethods[smoothing.method.type];
        if (smooth) {
            const smoothed = smooth(samples, smoothing.method.options);
            const originalTotal = samples.reduce((total, sample) => total + sample.count, 0);
            const smoothedTotal = smoothed.reduce(
                (total, sample) => total + Math.max(0, sample.count),
                0
            );
            if (originalTotal > 0 && smoothedTotal > 0) {
                activeWidgetIds.forEach((widgetId, index) => {
                    displayCounts.set(
                        widgetId,
                        Math.max(0, smoothed[index].count) * originalTotal / smoothedTotal
                    );
                });
            }
        }
    }

    return {
        boxes: buildSuperAggregateBoxes({
            superProvenance,
            getColor,
            width,
            interactionCounts,
            displayCounts: smoothed ? displayCounts : undefined,
            lastInteractionTimes,
        }),
        clipping,
        clippingNotice: clipNotice([clipping]),
        ...(smoothed ? { smoothed } : {}),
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
