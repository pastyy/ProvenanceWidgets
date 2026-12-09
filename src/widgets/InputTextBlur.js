import { interpolateOranges, scaleLinear } from "d3";
import { getContrastColor, getScentColor } from "../shared/logic/barAppearance.js";

const displayValue = value => value || "<empty>";

export function TextBlurAggregate({ groups, provenance, selected, onSelect, visualize }) {
    return groups.map(({ length, count, values }) => (
        <div
            key={length}
            role="group"
            aria-label={`Length ${length}, ${count} ${count === 1 ? "submission" : "submissions"}`}
            style={{
                display: "flex",
                alignItems: "baseline",
                gap: "8px",
                padding: "6px 10px",
                borderBottom: "1px solid #eee",
            }}
        >
            <span style={{ flex: "0 0 3rem", color: "#495057" }}>{length} ch.</span>
            <div style={{ display: "flex", gap: "4px", minWidth: 0, overflowX: "auto" }}>
                {values.map(([value, frequency]) => {
                    const backgroundColor = visualize
                        ? getScentColor(value, provenance, interpolateOranges)
                        : undefined;
                    return (
                        <button
                            key={value}
                            type="button"
                            role="option"
                            aria-selected={selected === value}
                            onMouseDown={event => event.preventDefault()}
                            onClick={event => onSelect(value, event)}
                            style={{
                                backgroundColor,
                                color: getContrastColor(backgroundColor),
                                padding: "2px 5px",
                                border: "1px solid #ced4da",
                                borderRadius: "3px",
                                flex: "0 0 auto",
                                maxWidth: "100%",
                                overflowWrap: "anywhere",
                                textAlign: "left",
                                cursor: "pointer",
                            }}
                        >
                            {displayValue(value)} · {frequency}
                        </button>
                    );
                })}
            </div>
        </div>
    ));
}

export function TextBlurTemporal({ points, mode, width, onRestore }) {
    if (!points.length) return null;

    const time = mode === "time";
    const position = time ? "seconds" : "index";
    const xMax = points.reduce((max, point) => Math.max(max, point[position]), 1);
    const yMax = points.reduce((max, point) => Math.max(max, point.length), 1);
    const chartWidth = Math.max(width || 320, 200);
    const left = 34;
    const right = chartWidth - 22;
    const bottom = 122;
    const x = scaleLinear([0, xMax], [left, right]);
    const y = scaleLinear([0, yMax], [bottom, 27]).nice(4);
    const xTicks = x.ticks(4).filter(tick => time || Number.isInteger(tick));
    const yTicks = y.ticks(4).filter(Number.isInteger);
    return (
        <svg
            viewBox={`0 0 ${chartWidth} 166`}
            style={{ width: "100%", display: "block" }}
            role="group"
            aria-label={`Search length by ${time ? "elapsed time" : "submission order"}`}
        >
            <g fill="#495057" fontSize="11">
                <text x={left} y="15">Characters</text>
                <text x={(left + right) / 2} y="156" textAnchor="middle">
                    {time ? "Elapsed time (s)" : "Submission #"}
                </text>
                {xTicks.map(tick => (
                    <text key={tick} x={x(tick)} y={bottom + 15} textAnchor="middle">{tick}</text>
                ))}
                {yTicks.map(tick => (
                    <g key={tick}>
                        <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="#dedede" />
                        <text x={left - 7} y={y(tick) + 4} textAnchor="end">{tick}</text>
                    </g>
                ))}
            </g>
            {points.map(point => {
                const timeLabel = time ? ` · ${point.seconds}s elapsed` : "";
                const units = point.length === 1 ? "character" : "characters";
                const label = `#${point.index} · ${displayValue(point.value)} · ${point.length} ${units}${timeLabel}`;
                return (
                    <circle
                        key={point.index}
                        cx={x(point[position])}
                        cy={y(point.length)}
                        r="4"
                        fill={interpolateOranges(0.3 + (0.7 * (point.index - 1)) / (points.length - 1 || 1))}
                        stroke="#fff"
                        strokeWidth="0.5"
                        style={{ cursor: "pointer" }}
                        role="button"
                        tabIndex={0}
                        aria-label={label}
                        onClick={() => onRestore(point.value)}
                        onKeyDown={event => {
                            if (event.key !== "Enter" && event.key !== " ") return;
                            event.preventDefault();
                            onRestore(point.value);
                        }}
                    >
                        <title>{label}</title>
                    </circle>
                );
            })}
        </svg>
    );
}
