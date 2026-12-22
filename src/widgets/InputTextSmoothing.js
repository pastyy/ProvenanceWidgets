import { useMemo, useState } from "react";
import { interpolateOranges } from "d3";
import useElementSize from "../shared/hooks/useElementSize.js";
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
const labelWidth = 88;
const names = { scatter: "Scatter", bar: "Bar", heatmap: "Heatmap" };

function markStyle(type, { x, width, intensity }, icon) {
    const color = interpolateOranges(intensity);
    if (type === "scatter") return {
        left: x + width / 2, top: "50%", transform: "translate(-50%, -50%)",
        width: Math.max(16, Math.min(19, width * 0.9)), aspectRatio: "1", clipPath: icon,
        background: `color-mix(in srgb, ${color} 80%, black)`,
    };
    if (type === "bar") return { left: x, width, height: 24, background: color };
    const gap = Math.min(1, width / 4);
    return { left: x + gap, width: width - 2 * gap, top: 2, height: 20, borderRadius: 2, background: color };
}

export default function InputTextSmoothing({ id, label, records, mode, zoom, onRestore }) {
    const history = useMemo(() => textHistory(records), [records]);
    const total = history.values.length;
    const [measure, { width }] = useElementSize();
    const [selection, setSelection] = useState(null);
    const brush = zoom && total > 1;
    const [start, end] = brush && selection && selection[1] <= total ? selection : [0, total];
    const zoomed = start > 0 || end < total;
    const { rows, type, px, span } = textTracks(history, width, mode, [start, end]);
    const heat = type === "heatmap";
    const overlap = type === "scatter" ? px < 18 : type === "bar" && px < 1;
    if (!total) return <div style={{ padding: 10 }}>No interactions yet</div>;

    return (
        <div data-provenance-chart-target={id} data-text-mode={type}
            style={{ padding: "8px 0", color: "#495057", fontSize: 12 }}>
            <div style={{ padding: "0 8px 6px" }}>
                {names[type]} · {total} {total === 1 ? "interaction" : "interactions"}
                {zoomed && ` · #${start + 1}–${end}`}
                {heat ? ` · up to ${span} per bin` : ` · ${px.toFixed(2)} px/event`}
            </div>
            <div style={{ maxHeight: 150, overflowY: "auto", overflowX: "hidden", scrollbarGutter: "stable" }}>
                {history.labels.map((value, index) => {
                    const icon = shapes[index % shapes.length];
                    const name = value || "<empty>";
                    return (
                        <button key={value} type="button" data-provenance-temporal-value={value}
                            aria-label={`Restore ${label} to ${name}`} onClick={() => onRestore(value)}
                            style={{ display: "flex", width: "100%", alignItems: "center", padding: "3px 12px 3px 6px",
                                border: 0, background: "transparent", color: "inherit", font: "inherit", textAlign: "left", cursor: "pointer" }}>
                            <span title={name} style={{ width: labelWidth, boxSizing: "border-box", paddingRight: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                <span aria-hidden="true" style={{ display: "inline-block", width: 10, height: 10, clipPath: icon, background: "currentColor" }} /> {name}
                            </span>
                            <span ref={index === 0 ? measure : undefined} data-provenance-selection-track={id}
                                style={{ flex: 1, height: 24, position: "relative", background: "#E5E5E5", overflow: "hidden" }}>
                                {rows.get(value).map(mark => (
                                    <span key={mark.first}
                                        title={`${name} · #${mark.first}` + (heat ? `–${mark.last} · ${mark.count} of ${mark.last - mark.first + 1}` : "")}
                                        style={{ position: "absolute", top: 0, ...markStyle(type, mark, icon) }} />
                                ))}
                            </span>
                        </button>
                    );
                })}
            </div>
            {brush && width > 0 && (
                <div style={{ marginLeft: labelWidth + 6, width }}>
                    <TemporalZoomBrush id={id} label={label} mode="interaction" domain={[1, total]}
                        value={[start / total * 100, end / total * 100]}
                        onChange={range => {
                            const next = textRange(range, total);
                            setSelection(next[0] === 0 && next[1] === total ? null : next);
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
            <div style={{ padding: "6px 8px 0" }}>
                Gray = unselected · Darker orange = {heat ? "higher share (max at 75%)" : "more recent"}
                {overlap && " · Marks may overlap"}
            </div>
        </div>
    );
}
