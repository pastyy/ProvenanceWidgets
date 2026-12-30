import { useLayoutEffect, useMemo, useRef, useState } from "react";
import DropdownBarLabel from "../shared/components/DropdownBarLabel.js";
import CheckboxZoomAxis from "../shared/components/CheckboxZoomAxis.js";
import TimeZoomBrush from "../shared/components/TimeZoomBrush.js";
import SelectionBins, { useSelectionBins } from "../shared/components/SelectionBins.js";
import useProvenanceTooltip from "../provenance/hooks/useProvenanceTooltip.js";
import useElementSize from "../shared/hooks/useElementSize.js";
import { useLinkedSelection } from "../shared/contexts/CrossFilterContext.js";
import { focusMatches } from "../shared/logic/crossFilter.js";
import { ROW_HORIZONTAL_PADDING as trackInset, TIMELINE_HEIGHT, TIMELINE_ROW_GAP, timelineLabelStyle, selectionTimelineBarStyle, selectionTimelineColor } from "../shared/logic/barAppearance.js";
import { selectionBinConfig, selectionHistory, smoothConfig, shouldSmooth, textHistory, textTracks } from "../shared/logic/scalability/index.js";
import InputTextSmoothing from "./InputTextSmoothing.js";

const rowHeight = `calc(${TIMELINE_HEIGHT}px + ${TIMELINE_ROW_GAP})`;
const halfGap = `calc(${TIMELINE_ROW_GAP} / 2)`;

export function InputTextHistory({ id, label, records, mode, scalability, height, onRestore }) {
    const linked = useLinkedSelection();
    const { history, bins, smoothing } = useMemo(() => {
        const entries = records.filter(r => r.kind === "interaction" && typeof r.value === "string");
        const include = linked ? (record, ordinal) => focusMatches(linked, record, id, ordinal) : undefined;
        const bins = selectionHistory(records, mode, selectionBinConfig(scalability, mode), include);
        const history = textHistory(entries, { newestFirst: true, include, timeline: mode === "time" && !bins ? records : undefined });
        if (bins) bins.colorFor = item => selectionTimelineColor((item.index - 1) / Math.max(1, entries.length - 1));
        const config = smoothConfig(scalability, "temporal_view");
        const smoothing = config.enabled && {
            method: shouldSmooth(records, config.trigger) ? config.method : null,
        };
        return { history, bins, smoothing };
    }, [records, mode, scalability, linked, id]);
    return <InputTextTracks id={id} label={label} history={history} height={height} onRestore={onRestore}
        bins={bins} smoothing={smoothing} empty={linked && !history.values.length} />;
}

function TextRow({ id, label, value, measure, width, marks, bins, smoothing, tooltip, onRestore, order }) {
    const name = value || "<empty>";
    const binning = useSelectionBins(bins, value, width);
    const tooltipId = useProvenanceTooltip();
    const Mark = onRestore ? "button" : "span";
    return (
        <div data-provenance-temporal-value={value} title={name}
            style={{ display: "flex", alignItems: "center", scrollSnapAlign: "start",
                position: "relative", paddingInline: trackInset, minWidth: 0, order,
                ...(smoothing && { paddingBlock: halfGap }) }}>
            <span title={name} style={{
                ...timelineLabelStyle, pointerEvents: "none",
                ...(smoothing
                    ? { minWidth: 0, lineHeight: "20px", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }
                    : { position: "absolute", insetInline: trackInset, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }),
            }}>
                {smoothing ? name : <DropdownBarLabel showTimeline binning={binning}>{name}</DropdownBarLabel>}
            </span>
            <div ref={measure} data-provenance-selection-track={id}
                style={{ overflow: "hidden", background: "#F9F9F9",
                    ...(smoothing
                        ? { position: "absolute", insetInline: trackInset, insetBlock: halfGap }
                        : { flex: 1, height: TIMELINE_HEIGHT, position: "relative" }) }}>
                {binning && <SelectionBins binning={binning} value={value} widgetId={label} tooltipId={tooltipId}
                    onRestore={onRestore} background="transparent" />}
                {marks?.map(mark => (
                    <Mark key={mark.first} {...tooltip?.(mark.first - 1)}
                        type={onRestore ? "button" : undefined}
                        {...(onRestore && { "aria-label": `Restore ${label} to ${name}` })}
                        onClick={onRestore ? () => onRestore(value) : undefined}
                        title={tooltip ? undefined : `${name} · #${mark.first}`}
                        style={{ padding: 0, ...selectionTimelineBarStyle(mark.x, mark.width, selectionTimelineColor(mark.recency)) }} />
                ))}
            </div>
        </div>
    );
}

export default function InputTextTracks({ id, label, history, height, onRestore, empty, mode = "interaction", reverseRows, brush, domain, notice, tooltip, bins, smoothing }) {
    const panel = useRef(null);
    const list = useRef(null);
    const [measure, { width }] = useElementSize();
    const [moreBelow, setMoreBelow] = useState(false);
    const rows = !bins && !smoothing ? textTracks(history, width) : null;
    const firstLabel = reverseRows ? history.labels.at(-1) : history.labels[0];
    const available = height - (brush ? 68 : 0) - (domain ? 42 : 0);
    const checkScroll = () => {
        const el = list.current;
        if (el) setMoreBelow(el.scrollHeight - el.clientHeight - el.scrollTop > 1);
    };
    useLayoutEffect(() => {
        if (list.current) list.current.scrollTop = 0;
        checkScroll();
    }, [firstLabel, history.labels.length, width, available]);

    return (
        <div ref={panel} style={{ padding: "15px 0", color: "black" }}>
            {smoothing && <style>{`
                [data-text-mode="trajectory"]::-webkit-scrollbar { width: 9px; }
                [data-text-mode="trajectory"]::-webkit-scrollbar-thumb { background: #adb5bd; border-radius: 5px; }
            `}</style>}
            {notice}
            {empty && <div data-provenance-empty-selection={id}>No interactions in the selected range</div>}
            {brush && <div style={{ marginInline: trackInset }}>
                <TimeZoomBrush id={id} label={label} widget="input-text" mode={mode} {...brush} />
            </div>}
            {!history.labels.length && !empty && !notice && <div style={{ padding: 10 }}>No interactions yet</div>}
            <div ref={list} data-provenance-chart-target={id} data-text-mode={smoothing ? "trajectory" : bins ? "binning" : "bar"}
                onScroll={checkScroll} style={{ maxHeight: smoothing ? available : `round(down, ${available}px, ${rowHeight})`,
                    scrollSnapType: smoothing ? "none" : "y mandatory", overflowY: "auto", overflowX: "hidden" }}>
                <div style={{ position: "relative", display: "grid", gridAutoRows: smoothing ? "auto" : rowHeight }}>
                    {history.labels.map((value, index) => (
                        <TextRow key={value} id={id} label={label} value={value} measure={index === 0 ? measure : undefined}
                            width={width} marks={rows?.get(value)} bins={bins} smoothing={smoothing}
                            tooltip={tooltip} onRestore={onRestore} order={reverseRows ? -index : undefined} />
                    ))}
                    {smoothing && <InputTextSmoothing history={history} width={width} inset={trackInset} method={smoothing.method} />}
                </div>
            </div>
            {moreBelow && <div aria-hidden="true" style={{ height: 15, marginBottom: -15, textAlign: "center", color: "#495057", fontSize: 12 }}>▼</div>}
            {domain && <CheckboxZoomAxis id={id} elementRef={panel} domain={domain} mode={mode} />}
        </div>
    );
}
