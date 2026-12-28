import { strategyConfig } from "../../composite.js";

/** Slider windows use absolute values and domain spans, never item indices. */

export function aggWinConfig({ scalability, min, max }) {
    const aggregateView = strategyConfig(scalability, "aggregate_view", "window");
    const options = aggregateView?.strategy === "window"
        ? aggregateView.window_options : undefined;
    const domainValid = Number.isFinite(min) && Number.isFinite(max) &&
        max > min && Number.isFinite(max - min);
    const windowable = domainValid && Number.isInteger(min) && Number.isInteger(max);
    const floor = Number.isFinite(min) ? min : 0;
    const span = domainValid ? max - min : 0;
    const size = windowable && Number.isInteger(options?.window_size) && options.window_size > 0
        ? Math.min(span, options.window_size)
        : span;
    const requestedStart = Number.isInteger(options?.window_start)
        ? options.window_start
        : floor;
    const maxStart = domainValid ? max - size : floor;

    return {
        min: floor,
        max: domainValid ? max : floor,
        size,
        requestedStart,
        start: Math.min(maxStart, Math.max(floor, requestedStart)),
        maxStart,
        enabled: windowable && size > 0 && size < span,
    };
}
