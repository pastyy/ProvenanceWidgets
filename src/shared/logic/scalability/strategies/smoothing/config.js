import {
    DEF_EVENT_LIMIT,
    DEF_TIME_LIMIT,
} from "../../shared/defaults.js";
import { strategyConfig } from "../../composite.js";
import { shouldSmooth } from "./trigger.js";

const positive = (value, fallback) =>
    typeof value === "number" && Number.isFinite(value) && value > 0
        ? value : fallback;

function smoothingTrigger(trigger) {
    const type = trigger?.type === "time" ? "time" : "interaction";
    const threshold = positive(trigger?.threshold, type === "time"
        ? DEF_TIME_LIMIT : DEF_EVENT_LIMIT);
    return { type, threshold: Math.max(1, Math.floor(threshold)) };
}

export function resolveCategoricalTemporalSmoothing(scalability, records) {
    const config = strategyConfig(scalability, "temporal_view", "smoothing");
    const options = config?.smoothing_options;
    const radius = options?.blur_radius;
    return {
        active: config?.strategy === "smoothing" && shouldSmooth(records, smoothingTrigger(options?.trigger)),
        blurRadius: Number.isFinite(radius) ? Math.max(0, radius) : 1.2,
    };
}

export function resolveTextTemporalSmoothing(scalability, records) {
    const config = smoothConfig(scalability, "temporal_view");
    return config.enabled ? { method: shouldSmooth(records, config.trigger) ? config.method : null } : null;
}

/** Smoothing is opt-in per view. Unsupported methods never fall back to Savgol. */
export function smoothConfig(scalability, view = "aggregate_view") {
    const config = strategyConfig(scalability, view, "smoothing");
    const options = config?.smoothing_options ?? {};
    const method = options.method ?? { type: "savgol", options: {} };
    const methodOptions = method.options ?? {};
    const smoothMethod = method.type === "gaussian" ? {
        type: "gaussian",
        options: {
            sigma: positive(methodOptions.sigma, 2),
            truncate: positive(methodOptions.truncate, 3),
        },
    } : method.type === "bspline" ? {
        type: "bspline",
        options: {
            degree: Number.isInteger(methodOptions.degree) && methodOptions.degree >= 1 &&
                methodOptions.degree <= 5 ? methodOptions.degree : 3,
            smoothing_factor: typeof methodOptions.smoothing_factor === "number" &&
                Number.isFinite(methodOptions.smoothing_factor) &&
                methodOptions.smoothing_factor >= 0 && methodOptions.smoothing_factor <= 1
                ? methodOptions.smoothing_factor : 0.5,
            knot_spacing: positive(methodOptions.knot_spacing, 10),
        },
    } : {
        type: method.type,
        options: {
            window_size: Number.isInteger(methodOptions.window_size) &&
                methodOptions.window_size >= 3 && methodOptions.window_size % 2 === 1
                ? methodOptions.window_size : 5,
            degree: Number.isInteger(methodOptions.degree) && methodOptions.degree >= 1
                ? methodOptions.degree : 3,
        },
    };
    return {
        enabled: config?.strategy === "smoothing" && ["savgol", "gaussian", "bspline"].includes(method.type),
        method: smoothMethod,
        trigger: smoothingTrigger(options.trigger),
    };
}
