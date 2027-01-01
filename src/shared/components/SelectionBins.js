import { selectionTimelineColor, TIMELINE_HEIGHT } from "../logic/barAppearance.js";
import TemporalBin, { temporalBinRange } from "./TemporalBin.js";

export function selectionBinsForRow(history, value) {
    if (!history) return null;
    const { rows, ...layout } = history;
    return { ...layout, bins: rows.get(value) };
}

export default function SelectionBins({ binning, value, tooltipId, widgetId, background = "#fff" }) {
    const { bins, end, offset, peak, timed } = binning;
    return (
        <div style={{ position: "relative", width: "100%", height: TIMELINE_HEIGHT, background, overflow: "hidden" }}>
            {bins && Array.from(bins.values(), ({ lower, upper, count, recency }) => count > 0 && (
                <TemporalBin key={lower} left={end ? lower / end * 100 : 0} width={end ? (upper - lower) / end * 100 : 100}
                    count={count} peak={peak} color={selectionTimelineColor(recency)} tooltip={tooltipId}
                    content={[`${widgetId}: ${value}`, temporalBinRange(lower + offset, upper + offset, timed), `Count: ${count}`].join("\n")}
                    data-provenance-timeline-bar="true" data-provenance-temporal-value={value} />
            ))}
        </div>
    );
}
