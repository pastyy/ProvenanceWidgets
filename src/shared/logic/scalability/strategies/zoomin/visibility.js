import { DEF_ZOOM_VIS } from "../../shared/defaults.js";
import { timeZoomMetric } from "./autoZoom.js";

/** Whether temporal zoom tools are active for the current trigger state. */
export const showTimeZoom = ({
    entries = [],
    visibility = DEF_ZOOM_VIS,
    trigger = {},
}) => {
    // Only delayed visibility depends on the threshold. Auto-zoom is handled separately.
    if (visibility === "off") return false;
    if (visibility !== "after-trigger" && visibility !== "after-threshold") return true;

    const threshold = Number(trigger.threshold);
    if (!Number.isFinite(threshold) || threshold <= 0) return false;

    return timeZoomMetric(entries, trigger.type) >= threshold;
};
