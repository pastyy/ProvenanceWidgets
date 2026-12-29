import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { interpolateOranges } from "d3";
import DropdownBarLabel from "../shared/components/DropdownBarLabel.js";
import { CHECKBOX_GAP, TIMELINE_HEIGHT, TIMELINE_ROW_GAP, timelineLabelStyle, selectionTimelineBarStyle } from "../shared/logic/barAppearance.js";
import { INPUT_TEXT_TEMPORAL_HEIGHT } from "./Chart.js";
import useElementSize from "../shared/hooks/useElementSize.js";
import { useCrossFilterSource, useLinkedSelection } from "../shared/contexts/CrossFilterContext.js";
import { focusFromPoints, selectFocusPoints } from "../shared/logic/crossFilter.js";
import TemporalZoomBrush from "../shared/components/TemporalZoomBrush.js";
import ZoomedRangeAxis from "../shared/components/ZoomedRangeAxis.js";
import { textHistory, textRange, textTracks } from "../shared/logic/scalability/index.js";

// Use the same silhouettes at both sizes, independent of the system font.
const shapes = [
    "circle(50%)",
    "polygon(50% 0, 100% 100%, 0 100%)",
    "inset(0)",
    "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)",
    "polygon(50% 0, 65% 35%, 100% 50%, 65% 65%, 50% 100%, 35% 65%, 0 50%, 35% 35%)",
    "polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)",
];
const labelWidth = 104;
const rowHeight = `calc(${TIMELINE_HEIGHT}px + ${TIMELINE_ROW_GAP})`;
// Center the same track width as Checkbox (22px Lara control + gap), inside the panel's 1px borders.
const trackInset = (22 + CHECKBOX_GAP) / 2 - 1;

function markStyle(type, { x, width, intensity }, icon, diameter) {
    const color = interpolateOranges(intensity);
    if (type === "scatter") {
        return {
            left: x + width / 2, top: "50%", transform: "translate(-50%, -50%)",
            width: diameter, aspectRatio: "1", clipPath: icon,
            background: `color-mix(in srgb, ${color} 80%, black)`,
        };
    }
    if (type === "bar") return { left: x, width, height: TIMELINE_HEIGHT, background: color };
    const gap = Math.min(1, width / 4);
    return { left: x + gap, width: width - 2 * gap, top: 2, height: 20, borderRadius: 2, background: color };
}

export default function InputTextSmoothing({ id, label, records, mode, zoom, plainTracks, timed, onRestore }) {
    const sourceRecords = useMemo(() => records.filter(record => record.kind === "interaction" && typeof record.value === "string"), [records]);
    const points = useMemo(() => sourceRecords.map((record, position) => ({ record, position, ordinal: position + 1 })), [sourceRecords]);
    const linkedSelection = useLinkedSelection();
    const linked = useMemo(() => selectFocusPoints(linkedSelection, points, id), [linkedSelection, points, id]);
    const source = useCrossFilterSource(id, JSON.stringify([mode, zoom]), records);
    const history = useMemo(() => textHistory(
        linked ? linked.points.map(point => point.record) : sourceRecords,
        { newestFirst: plainTracks, timeline: timed ? records : undefined }
    ), [linked, sourceRecords, plainTracks, timed, records]);
    const total = sourceRecords.length;
    const [measure, { width }] = useElementSize();
    const [selection, setSelection] = useState(null);
    const brush = zoom && total > 1;
    const localRange = brush && selection && selection[1] <= total ? selection : [0, total];
    const [start, end] = linked ? linked.range ? [linked.range[0], linked.range[1] + 1] : [0, 0] : localRange;
    const zoomed = end > start && (start > 0 || end < total);
    // Reserve the brush and range axis, then fit only complete rows above them.
    const availableHeight = INPUT_TEXT_TEMPORAL_HEIGHT - (brush ? 68 : 0) - (zoomed ? 36 : 0);
    const { rows, type, px } = textTracks(history, width, mode, linked ? [0, history.values.length] : [start, end]);
    const diameter = Math.max(1, Math.min(11, px * 0.75));
    const heat = type === "heatmap";
    const Mark = onRestore ? "button" : "span";
    const list = useRef(null);
    const [moreBelow, setMoreBelow] = useState(false);
    const checkScroll = () => {
        const el = list.current;
        if (el) setMoreBelow(el.scrollHeight - el.clientHeight - el.scrollTop > 1);
    };
    useLayoutEffect(() => {
        if (plainTracks && list.current) list.current.scrollTop = 0;
    }, [plainTracks, history.labels[0]]);
    useLayoutEffect(checkScroll, [history.labels.length, width, brush, zoomed]);
    if (!total) return <div style={{ padding: 10 }}>No interactions yet</div>;

    return (
        <div data-provenance-chart-target={id} data-text-mode={type}
            style={{ display: "flex", flexDirection: "column", maxHeight: INPUT_TEXT_TEMPORAL_HEIGHT,
                boxSizing: "content-box", padding: "15px 0", color: "black" }}>
            {linked?.state === "empty" && <div data-provenance-empty-selection={id}>No interactions in the selected range</div>}
            <div ref={list} onScroll={checkScroll}
                style={{ display: "grid", gridAutoRows: rowHeight, maxHeight: `round(down, ${availableHeight}px, ${rowHeight})`,
                    scrollSnapType: "y mandatory", overflowY: "auto", overflowX: "hidden", scrollbarGutter: plainTracks ? "auto" : "stable" }}>
                {history.labels.map((value, index) => {
                    const icon = plainTracks ? null : shapes[index % shapes.length];
                    const name = value || "<empty>";
                    return (
                        <div key={value} data-provenance-temporal-value={value}
                            title={plainTracks ? name : undefined}
                            style={{ display: "flex", alignItems: "center", scrollSnapAlign: "start",
                                ...(plainTracks ? { position: "relative", paddingInline: trackInset, minWidth: 0 } : { padding: "0 12px 0 6px" }) }}>
                            {plainTracks ? (
                                <span title={name} style={{
                                    ...timelineLabelStyle, position: "absolute", insetInline: trackInset,
                                    pointerEvents: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                                }}>
                                    <DropdownBarLabel showTimeline>{name}</DropdownBarLabel>
                                </span>
                            ) : (
                                <span title={name} style={{
                                    width: labelWidth, boxSizing: "border-box", paddingRight: 4,
                                    display: "flex", alignItems: "center", gap: 4,
                                }}>
                                    <span aria-hidden="true" style={{ flex: "0 0 10px", height: 10, clipPath: icon, background: "currentColor" }} />
                                    <span style={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2,
                                        overflow: "hidden", overflowWrap: "anywhere", whiteSpace: "normal" }}>{name}</span>
                                </span>
                            )}
                            <span ref={index === 0 ? measure : undefined} data-provenance-selection-track={id}
                                style={{ flex: 1, height: TIMELINE_HEIGHT, position: "relative", overflow: "hidden",
                                    background: plainTracks ? "#F6F6F6" : "#E5E5E5" }}>
                                {rows.get(value).map(mark => (
                                    <Mark key={mark.first}
                                        type={onRestore ? "button" : undefined}
                                        aria-label={onRestore ? `Restore ${label} to ${name}` : undefined}
                                        onClick={onRestore ? () => onRestore(value) : undefined}
                                        title={`${name} · #${mark.first}` + (heat ? `–${mark.last} · ${mark.count} of ${mark.last - mark.first + 1}` : "")}
                                        style={plainTracks
                                            ? { padding: 0, ...selectionTimelineBarStyle(mark.x, mark.width, interpolateOranges(mark.intensity)) }
                                            : { position: "absolute", top: 0, ...markStyle(type, mark, icon, diameter) }} />
                                ))}
                            </span>
                        </div>
                    );
                })}
            </div>
            {moreBelow && <div aria-hidden="true" style={{ width: brush ? labelWidth : "100%", height: 15, marginBottom: -15,
                textAlign: "center", color: "#495057", fontSize: 12, lineHeight: "15px" }}>▼</div>}
            {brush && width > 0 && (
                <div style={{ marginLeft: labelWidth + 6, marginTop: -12, width }}>
                    <TemporalZoomBrush id={id} label={label} mode="interaction" domain={[1, total]}
                        value={[start / total * 100, end / total * 100]}
                        selectionState={linked?.state}
                        onChange={range => {
                            const next = textRange(range, total);
                            const full = next[0] === 0 && next[1] === total;
                            setSelection(full ? null : next);
                            const selected = points.slice(next[0], next[1]).map(point => ({ ...point,
                                record: { ...point.record, focusOrdinal: point.ordinal },
                            }));
                            source.publish(full ? null : focusFromPoints(selected, [0, Infinity]));
                        }}
                        onCommit={range => window.dispatchEvent(new CustomEvent("provenance-widgets", {
                            detail: { id, widget: "input-text", mode: "interaction", interaction: "brush-end", data: { selection: range } },
                        }))} />
                    {zoomed && (
                        <div style={{ position: "relative", height: 36 }}>
                            <ZoomedRangeAxis domain={[start + 1, end]} pixelLength={width} integerTicks
                                axisKind="interactions" horizontalInset={0} rightInset={0} theme="light" />
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
