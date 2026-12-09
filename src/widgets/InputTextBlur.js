import { interpolateOranges, scaleLinear } from "d3";
import { useState } from "react";
import { getContrastColor, getScentColor } from "../shared/logic/barAppearance.js";

const displayValue = value => value || "<empty>";
const labelStyle = {
    padding: 0,
    border: 0,
    background: "none",
    color: "inherit",
    font: "inherit",
    whiteSpace: "nowrap",
};
const rowStyle = {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "6px 10px",
    minHeight: "32px",
    boxSizing: "border-box",
};

export function TextBlurAggregate({ groups, provenance, selected, onSelect, visualize }) {
    const maxCount = groups.reduce((max, group) => Math.max(max, group.count), 1);
    return groups.map(({ length, count, values }) => {
        const width = `${count / maxCount * 100}%`;
        let offset = 0;
        const segments = values.map(([value, frequency]) => {
            const start = offset;
            offset += frequency;
            const color = getScentColor(value, provenance, interpolateOranges) || "#f4bd88";
            const mask = getContrastColor(color) === "white" ? "#000" : "transparent";
            return {
                value,
                color,
                width: `${frequency / count * 100}%`,
                maskStop: `${mask} ${start / count * 100}% ${offset / count * 100}%`,
            };
        });
        const maskImage = `linear-gradient(to right, ${segments.map(segment => segment.maskStop).join(",")})`;
        return (
            <div key={length} role="group" aria-label="Searches of the same length"
                style={{ position: "relative", overflow: "hidden" }}
            >
                {visualize && (
                    <div
                        aria-hidden="true"
                        data-provenance-text-frequency
                        style={{
                            position: "absolute",
                            inset: "0 auto 0 0",
                            width,
                            display: "flex",
                            borderRadius: "0 4px 4px 0",
                            overflow: "hidden",
                        }}
                    >
                        {segments.map(segment => (
                            <span key={segment.value} style={{
                                width: segment.width,
                                backgroundColor: segment.color,
                                flexShrink: 0,
                            }} />
                        ))}
                    </div>
                )}
                <div
                    style={{ ...rowStyle, position: "relative", overflowX: "auto", color: "#000" }}
                    onScroll={event => event.currentTarget.nextElementSibling?.scrollTo(event.currentTarget.scrollLeft, 0)}
                >
                    {values.map(([value]) => (
                        <button
                            key={value}
                            type="button"
                            role="option"
                            style={{ ...labelStyle, cursor: "pointer" }}
                            aria-selected={selected === value}
                            onMouseDown={event => event.preventDefault()}
                            onClick={event => onSelect(value, event)}
                        >
                            {displayValue(value)}
                        </button>
                    ))}
                </div>
                {visualize && (
                    <div aria-hidden="true" style={{
                        position: "absolute",
                        inset: "0 auto 0 0",
                        width,
                        color: "#fff",
                        maskImage,
                        overflow: "hidden",
                        pointerEvents: "none",
                    }}>
                        <div style={rowStyle}>
                            {values.map(([value]) => <span key={value} style={labelStyle}>{displayValue(value)}</span>)}
                        </div>
                    </div>
                )}
            </div>
        );
    });
}

export function TextBlurTemporal({ points, mode, width, onRestore }) {
    const [activeIndex, setActiveIndex] = useState(null);
    if (!points.length) return null;

    const time = mode === "time";
    const shown = points[activeIndex] ?? points.at(-1);
    const value = displayValue(shown.value);
    const xMax = points.reduce((max, point) => Math.max(max, point.appearance), 1);
    const yMax = points.reduce((max, point) => Math.max(max, point.length), 1);
    const chartWidth = Math.max(width || 320, 200);
    const left = 34;
    const right = chartWidth - 22;
    const bottom = 116;
    const x = scaleLinear([0, xMax], [left, right]);
    const y = scaleLinear([0, yMax], [bottom, 27]).nice(4);
    const xTicks = x.ticks(4).filter(Number.isInteger);
    const yTicks = y.ticks(4).filter(Number.isInteger);
    const spread = Math.min(10, Math.abs(y(1) - y(0)) * 0.9);

    const chart = (
        <svg
            viewBox={`0 0 ${chartWidth} 166`}
            style={{ width: "100%", display: "block" }}
            role="group"
            aria-label="Search length by appearance number"
            onPointerLeave={() => setActiveIndex(null)}
            onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) setActiveIndex(null);
            }}
        >
            <g fill="#495057" fontSize="11">
                <text x={left} y="15">Characters</text>
                <text x={(left + right) / 2} y="156" textAnchor="middle">
                    Appearance #
                </text>
                {xTicks.map(tick => (
                    <text key={tick} x={x(tick)} y={bottom + 21} textAnchor="middle">{tick}</text>
                ))}
                {yTicks.map(tick => (
                    <g key={tick}>
                        <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="#dedede" />
                        <text x={left - 7} y={y(tick) + 4} textAnchor="end">{tick}</text>
                    </g>
                ))}
            </g>
            {points.map((point, index) => {
                const timeLabel = time ? ` · ${point.seconds}s elapsed` : "";
                const label = `${displayValue(point.value)} · appearance ${point.appearance}${timeLabel}`;
                const showValue = () => setActiveIndex(index);
                return (
                    <circle
                        key={point.index}
                        cx={x(point.appearance)}
                        cy={y(point.length) + point.offset * spread}
                        r="3"
                        fill={interpolateOranges(0.3 + 0.7 * index / (points.length - 1 || 1))}
                        stroke="#fff"
                        strokeWidth="0.5"
                        style={{ cursor: "pointer" }}
                        role="button"
                        tabIndex={0}
                        aria-label={label}
                        onPointerEnter={showValue}
                        onFocus={showValue}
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
    return (
        <>
            <div
                role="group"
                aria-label="Recorded value"
                title={value}
                style={{
                    height: "20px",
                    margin: "8px 12px 0",
                    color: "#495057",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                }}
            >
                Value <strong>{value}</strong>
            </div>
            {chart}
        </>
    );
}
