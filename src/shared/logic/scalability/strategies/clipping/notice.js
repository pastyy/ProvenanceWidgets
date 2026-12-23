import { resolveScalability } from "../../composite.js";
import { clipConfig } from "./config.js";
import { clipPeriod } from "./period.js";

export const NO_HIDDEN = "No hidden records";
export { NO_HIDDEN as NO_HIDDEN_RECORDS };

export function clipPeriods({ records, scalability, width, mode }) {
    scalability = resolveScalability(scalability, records);
    return ["temporal_view", "aggregate_view"].map(view => clipPeriod({
        records, mode, config: clipConfig(scalability, { view, width }),
    }));
}

/** Persistent while older history is hidden; synchronized views announce once. */
export function clipNotice(periods) {
    const messages = new Set();
    for (const period of periods) {
        if (!period.config.ready || period.boundary <= 0) continue;
        const hidden = Number(period.boundary.toFixed(2));
		const unit = period.config.triggerType === "time" ? "second" : "interaction";
        messages.add(`hide ${hidden} ${unit}${hidden === 1 ? "" : "s"}`);
    }
    return messages.size ? [...messages].join(" · ") : null;
}

/** Footprint badges report hidden interactions, including time-based clipping. */
export function clipBadgeText(periods) {
    const counts = new Set(periods
        .filter(period => period.config.strategy === "clipping" && period.config.ready && period.boundary > 0)
        .map(period => period.startCount)
        .filter(count => count > 0));
    return counts.size
        ? [...counts].map(count => `${count} record${count === 1 ? "" : "s"} hidden`).join(" · ")
        : null;
}

/** Only the displayed view determines whether the footprint carries a badge. */
export function activeClipBadge(options) {
    const period = clipPeriods(options).find(period =>
        period.config.view === (options.showTimeline ? "temporal_view" : "aggregate_view"));
    return {
        message: clipBadgeText([period]),
        revision: period.resetKey,
    };
}
