import { useId, useState } from "react";

const interactionLabel = ({ interaction, sequenceIndex }) =>
    `${interaction.widgetId} | Interaction ${sequenceIndex + 1} | ${interaction.time?.toLocaleString() ?? "Time unavailable"}`;

export default function SuperTemporalBins({ bins, widgetIds, onRestore }) {
    const [expanded, setExpanded] = useState(null);
    const detailsId = useId();
    const expandedBin = expanded && bins.find(bin => bin.lower === expanded.lower && bin.upper === expanded.upper);
    const details = expandedBin && (expanded.widgetId == null
        ? expandedBin.entries : expandedBin.widgets.get(expanded.widgetId));
    const tracks = new Map(widgetIds.map(widgetId => [widgetId, []]));
    bins.forEach(bin => bin.widgets.forEach((_, widgetId) => tracks.get(widgetId)?.push(bin)));

    const renderTrack = (widgetId, track) => (
        <div data-provenance-super-track={widgetId ?? undefined} key={widgetId == null ? "all" : `widget-${widgetId}`}
            style={{ display: "contents" }}>
            <span title={widgetId ?? undefined} style={{ alignSelf: "center", fontSize: 14,
                color: "#595959", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {widgetId ?? "All widgets"}
            </span>
            <div style={{ position: "relative", minHeight: widgetId == null ? 40 : 32, background: "#f7f7f7" }}>
                {track.map(bin => {
                    const entries = widgetId == null ? bin.entries : bin.widgets.get(widgetId);
                    const count = entries.length;
                    const open = count > 1 && expandedBin === bin && expanded.widgetId === widgetId;
                    const label = count === 1 ? interactionLabel(entries[0])
                        : `${widgetId ?? "All widgets"} | ${count} interactions | Bin ${Math.ceil(bin.lower) + 1} to ${Math.ceil(bin.upper)}`;
                    const groups = widgetId == null ? bin.widgets.values() : [entries];
                    return <button key={bin.lower} type="button" disabled={count === 1 && !onRestore}
                        data-provenance-super-bin={bin.lower} data-provenance-bin-count={count}
                        title={label} aria-label={`${count === 1 ? "Restore" : "Expand"} ${label}`}
                        aria-expanded={count > 1 ? open : undefined} aria-controls={open ? detailsId : undefined}
                        onClick={() => count === 1 ? onRestore?.(entries[0].interaction)
                            : setExpanded(open ? null : { lower: bin.lower, upper: bin.upper, widgetId })}
                        style={{ position: "absolute", insetBlock: 0, left: `${bin.left}%`, width: `${bin.width}%`,
                            border: "1px solid #777", borderRadius: 2, background: "none", padding: 0,
                            display: "grid", placeItems: "center", overflow: "hidden", cursor: "pointer" }}>
                        <span aria-hidden="true" style={{ position: "absolute", inset: 0, display: "flex", opacity: 0.6 }}>
                            {Array.from(groups, group => <span key={group[0].interaction.widgetId}
                                style={{ flex: group.length, backgroundColor: group.at(-1).interaction.color ?? "#999" }} />)}
                        </span>
                        <span aria-hidden="true" style={{ position: "relative", padding: "0 2px", whiteSpace: "nowrap",
                            borderRadius: 2, background: "#fff", color: "#222", font: "600 12px/1.4 sans-serif" }}>
                            {count}
                        </span>
                    </button>;
                })}
            </div>
        </div>
    );

    return <div data-provenance-super-binning>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, min(28%, 9rem)) minmax(0, 1fr)", gap: 4 }}>
            {renderTrack(null, bins)}
            {widgetIds.map(widgetId => renderTrack(widgetId, tracks.get(widgetId)))}
        </div>
        {details?.length > 1 && <div id={detailsId} data-provenance-super-bin-details
            style={{ marginTop: 8, border: "1px solid #ddd", padding: 8 }}>
            <button type="button" onClick={() => setExpanded(null)}>Close bin</button>
            <ol style={{ maxHeight: 160, overflow: "auto", marginBottom: 0 }}>
                {details.map(entry => <li key={entry.sequenceIndex}>
                    {onRestore ? <button type="button" onClick={() => onRestore(entry.interaction)}>
                        {interactionLabel(entry)}
                    </button> : interactionLabel(entry)}
                </li>)}
            </ol>
        </div>}
    </div>;
}
