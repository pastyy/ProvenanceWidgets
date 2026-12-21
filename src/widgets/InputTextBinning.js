import { interpolateOranges } from "d3";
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

export function TextBinningAggregate({ groups, provenance, selected, onSelect, visualize }) {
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
