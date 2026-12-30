import { cloneProvenanceValue as cloneProvValue } from "@provenance-widgets/core";
import { resolveScalability } from "../../composite.js";
import { clipConfig } from "./config.js";
import { clipPeriod } from "./period.js";

/** Rebuild only the visible text/numeric frequencies; registered history stays intact. */
export function recordAggView({
    records = [], provenance, strategyFactory, scalability, width = 0, mode = "interaction",
}) {
    scalability = resolveScalability(scalability, records);
    const config = clipConfig(scalability, { view: "aggregate_view", width });
    const period = clipPeriod({ records, config, mode });
    if (!period.boundary) return { ...period, aggregateProvenance: provenance, retainedRecords: records };

    const display = strategyFactory();
    // This period starts without a baseline. Its first interaction is selection 1.
    display.tooltipIndexOffset = 0;
    const remaining = records.slice(period.cutoff + 1).filter(record => record.kind === "interaction");
    for (const record of remaining) {
        display.insert(cloneProvValue(record.value), {
            time: new Date(record.timestamp), caller: record.caller,
            kind: record.kind, source: record.source,
        });
    }
    display.hasUserInteracted = remaining.length > 0;
    return { ...period, aggregateProvenance: display, retainedRecords: remaining };
}
