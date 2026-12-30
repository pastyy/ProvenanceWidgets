import { resolveScalability } from "../../composite.js";
import { smoothConfig } from "./config.js";
import { shouldSmooth } from "./trigger.js";
import {
    timeSeries,
    triggerRecords,
    smoothTime,
} from "./adapters/sliderTime.js";
import { smoothSavgol } from "./savgol.js";
import { smoothGaussian } from "./gaussian.js";
import { smoothBspline } from "./bspline.js";

export const timeMethods = {
    savgol: smoothSavgol,
    gaussian: smoothGaussian,
    bspline: smoothBspline,
};

/**
 * Resolve Slider temporal smoothing independently from aggregate smoothing.
 * The returned samples are display-only and never replace provenance records.
 */
export function timeSmoothView({
    scalability,
    entries = [],
    mode = "interaction",
    range = false,
    min,
    max,
}) {
    scalability = resolveScalability(scalability, triggerRecords(entries));
    const config = smoothConfig(scalability, "temporal_view");
    const inactive = { active: false, method: config.method.type, samples: [] };
    if (!config.enabled) return inactive;

    const records = triggerRecords(entries);
    if (!shouldSmooth(records, config.trigger)) return inactive;

    const series = timeSeries({ entries, mode, range });
    const smooth = timeMethods[config.method.type];
    if (!smooth) return inactive;
    const samples = smoothTime({
        series,
        method: config.method.options,
        smooth,
        min,
        max,
        range,
    });
    return {
        active: samples.length >= 2,
        method: config.method.type,
        samples,
    };
}
