import useProvenanceTooltip from "../../provenance/hooks/useProvenanceTooltip.js";
import TemporalBin, { temporalBinRange } from "./TemporalBin.js";

export default function SuperTemporalBins({ history, widgetIds }) {
    const tooltip = useProvenanceTooltip();
    const { bins, peak, colors } = history;
    const tracks = new Map(widgetIds.map(widgetId => [widgetId, []]));
    bins.forEach(bin => bin.widgets.forEach((_, widgetId) => tracks.get(widgetId)?.push(bin)));
    const widgetOrder = [...new Set([...widgetIds, ...bins.flatMap(bin => [...bin.widgets.keys()])])];
    const color = widgetId => colors?.get(widgetId) ?? "#999";

    const renderTrack = (widgetId, track) => (
        <div data-provenance-super-track={widgetId ?? undefined} key={widgetId ?? "all"} style={{ display: "contents" }}>
            <span title={widgetId ?? undefined} style={{ alignSelf: "center", fontSize: 14,
                color: "#595959", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {widgetId ?? "All widgets"}
            </span>
            <div style={{ position: "relative", height: 32, background: "#f7f7f7" }}>
                {track.map(bin => {
                    const count = widgetId == null ? bin.count : bin.widgets.get(widgetId);
                    const groups = widgetId == null ? widgetOrder.filter(key => bin.widgets.has(key)) : [];
                    const content = [widgetId ?? "All widgets", temporalBinRange(bin.lower, bin.upper, false), `Count: ${count}`,
                        ...groups.map(key => `${key}: ${bin.widgets.get(key)}`)].join("\n");
                    return <TemporalBin key={bin.lower} left={bin.left} width={bin.width} count={count} peak={peak}
                        color={widgetId == null ? undefined : color(widgetId)} tooltip={tooltip} content={content}
                        data-provenance-super-bin={bin.lower}>
                        {groups.map(key => <span key={key} aria-hidden="true" data-provenance-super-bin-widget={key}
                            style={{ flex: bin.widgets.get(key), minHeight: 0, pointerEvents: "none", backgroundColor: color(key) }} />)}
                    </TemporalBin>;
                })}
            </div>
        </div>
    );

    return <div data-provenance-super-binning style={{ display: "grid", gridTemplateColumns: "minmax(0, min(28%, 9rem)) minmax(0, 1fr)" }}>
        {renderTrack(null, bins)}
        {widgetIds.map(widgetId => renderTrack(widgetId, tracks.get(widgetId)))}
    </div>;
}
