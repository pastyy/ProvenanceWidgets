import {
    DEF_AGG_METHOD,
    DEF_TIME_METHOD,
} from "../../shared/defaults.js";
import { isCompositeView, strategyConfig } from "../../composite.js";

/** CSS pixels per record (or second for time) in the default threshold. */
export const PX_PER_RECORD = 10;

export function clipConfig(scalability, { view = "temporal_view", width = 0 } = {}) {
    const options = strategyConfig(scalability, view, "clipping");
    const strategy = options?.strategy ?? (view === "aggregate_view"
        ? DEF_AGG_METHOD : DEF_TIME_METHOD);
    const enabled = strategy === "clipping";
    const trigger = enabled ? options?.clipping_options?.trigger ?? {} : {};
    const cfgLimit = Number(trigger.threshold);
    const measuredWidth = Number(width);
    const threshold = Number.isFinite(cfgLimit) && cfgLimit > 0
        ? Math.max(1, Math.floor(cfgLimit))
        : Number.isFinite(measuredWidth) && measuredWidth > 0
            ? Math.max(1, Math.floor(measuredWidth / PX_PER_RECORD))
            : null;
    return {
        view,
        strategy,
        enabled,
        // Wait for layout when an explicit threshold is not supplied.
        ready: enabled && threshold !== null,
        ...(trigger.type === "time" && !isCompositeView(scalability, view) ? { ignoreSamples: true } : {}),
        triggerType: trigger.type === "time" ? "time" : "interaction",
        threshold,
    };
}
