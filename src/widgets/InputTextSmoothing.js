import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { curveMonotoneX, line, scaleLinear } from "d3";
import { selectionTimelineColor } from "../shared/logic/barAppearance.js";
import { textTrajectory } from "../shared/logic/scalability/index.js";

// Group equal colors into paths so long histories retain every dot without
// mounting one SVG element per submission.
function dotPaths(points, recency, rowY) {
    const paths = new Map();
    points.forEach(([x, y], i) => {
        const color = selectionTimelineColor(recency(i));
        paths.set(color, (paths.get(color) ?? "") + `M${x.toFixed(2)},${rowY(y)}h0`);
    });
    return paths;
}

export default function InputTextSmoothing({ history, width, inset, method }) {
    const { points, line: trajectory } = useMemo(() => textTrajectory(history, width, method), [history, width, method]);
    const svg = useRef(null);
    const [rowY, setRowY] = useState(() => y => y);
    // Wrapped names change row heights. Map both dots and fitted values to the
    // rendered centers without changing the data used by the smoothing method.
    useLayoutEffect(() => {
        const grid = svg.current?.parentElement;
        if (!grid) return;
        const measure = () => {
            const height = grid.offsetHeight;
            if (!height) return;
            const rows = [...grid.querySelectorAll("[data-provenance-temporal-value]")];
            const centers = rows.map(row => (row.offsetTop + row.offsetHeight / 2) * rows.length / height);
            setRowY(() => rows.length > 1 ? scaleLinear(rows.map((_, i) => i + 0.5), centers) : y => y);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(grid);
        return () => observer.disconnect();
    }, [history.labels, width]);
    const dots = useMemo(() => dotPaths(points, history.recency, rowY), [points, history.recency, rowY]);
    if (!width || !points.length) return null;
    const fitted = trajectory !== points;
    const path = line().y(point => rowY(point[1]));
    if (fitted) path.curve(curveMonotoneX);
    return (
        <svg ref={svg} data-text-trajectory={fitted ? method.type : "connected"}
            role="img" aria-label={points.length + " text interactions in chronological order"}
            viewBox={`0 0 ${width} ${history.labels.length}`} preserveAspectRatio="none"
            style={{ position: "absolute", top: 0, right: inset, width, height: "100%", overflow: "visible", pointerEvents: "none" }}>
            {trajectory.length > 1 && <path d={path(trajectory)} fill="none" stroke="#a85b2e"
                strokeWidth={1.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
            <g strokeLinecap="round" strokeWidth={width / points.length < 12 ? 4 : 9}>
                {[...dots].map(([color, d]) => <path key={color} d={d} stroke={color} vectorEffect="non-scaling-stroke" />)}
            </g>
        </svg>
    );
}
