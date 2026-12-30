import { SelectionProvenance as SelProvenance } from "@provenance-widgets/core";
import { resolveScalability, hasStrategy } from "../../composite.js";
import { clipConfig } from "./config.js";
import { clipPeriod } from "./period.js";

/** Pure display projection. Never mutate the controller, source records, or source strategy. */
function clippedView(records, provenance, config, mode, retainBoundarySelection) {
    const period = clipPeriod({ records, config, mode });
    const { boundary, cutoff, startTime } = period;
    if (!boundary) return { ...period, provenance };
    const remaining = records.slice(cutoff + 1).filter(record => record.kind === "interaction");
    const display = new SelProvenance();

    // Remember the selected set only to count later selection/deselection deltas.
    // Seed temporal intervals at the window edge; do not count the seed as a new aggregate interaction.
    {
        const baseline = records.slice(0, cutoff + 1).findLast(record => record.kind !== "sample");
        if (baseline) {
            display.insert(retainBoundarySelection ? baseline.value : [], { time: new Date(startTime), kind: "baseline" });
            if (config.view === "aggregate_view") {
                display.aggregateData.clear();
                for (const key of ["index", "selections", "interactions", "selectionIndex", "interactionIndex"]) {
                    display.domain.set(key, [0, 0]);
                }
            }
        }
    }
    for (const record of remaining) {
        const options = {
            time: new Date(record.timestamp), caller: record.caller,
            kind: record.kind, source: record.source,
        };
        display.insert(record.value, options);
    }
    return { ...period, provenance: display };
}

/** One configuration/trigger contract for all four categorical selection widgets. */
export function selTimeView({
    scalability, provenance, records = [], mode = "interaction", width = 0, retainBoundarySelection = true,
}) {
    scalability = resolveScalability(scalability, records);
    const resolveView = view => clippedView(
        records, provenance, clipConfig(scalability, { view, width }), mode,
        view !== "temporal_view" || retainBoundarySelection
    );
    const temporal = resolveView("temporal_view");
    const aggregate = resolveView("aggregate_view");
    const { start, end, latest } = temporal;
    const clipped = temporal.boundary > 0;
    return {
        temporalProvenance: temporal.provenance,
        aggregateProvenance: aggregate.provenance,
        timeDomain: clipped
            ? [temporal.startTime, Math.max(temporal.startTime + 1, latest)]
            : null,
        // Clipping replaces the display period; its brush cannot recover older periods.
        clippingEnabled: clipped,
        showTemporalAxis: hasStrategy(scalability, "temporal_view", "zoom_in") || !scalability?.temporal_view?.strategy,
        axis: temporal.config.enabled
            ? { active: false, domain: [start, end], unit: mode === "time" ? "seconds" : "interactions" }
            : null,
        startLabel: temporal.startLabel,
        nowLabel: temporal.nowLabel,
        resetKey: temporal.resetKey,
        period: temporal,
    };
}
