export default function LinkedFocusOverlay({ id, band, vertical = false, svg = false, width, height }) {
    if (!band || !band.every(Number.isFinite)) return null;
    const start = Math.max(0, Math.min(100, band[0]));
    const size = Math.max(0, Math.min(100, band[1]) - start);
    if (svg) {
        const length = vertical ? height : width;
        if (!(length > 0)) return null;
        const extent = Math.min(length, Math.max(2, size / 100 * length));
        const position = Math.max(0, Math.min(length - extent, start / 100 * length - (size === 0 ? extent / 2 : 0)));
        return <rect aria-hidden="true" data-provenance-linked-focus={id}
            x={vertical ? 0 : position} y={vertical ? position : 0}
            width={vertical ? width : extent} height={vertical ? extent : height}
            fill="rgba(23, 162, 184, 0.32)" stroke="rgba(23, 162, 184, 0.85)"
            strokeWidth="1" style={{ pointerEvents: "none" }} />;
    }
    const shift = start === 0 ? "0%" : start === 100 ? "-100%" : "-50%";
    return <div aria-hidden="true" style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 3 }}>
    <div data-provenance-linked-focus={id} style={{
        position: "absolute", pointerEvents: "none",
        background: "rgba(23, 162, 184, 0.22)",
        boxShadow: "inset 0 0 0 1px rgba(23, 162, 184, 0.65)",
        transform: size === 0 ? (vertical ? "translateY(" + shift + ")" : "translateX(" + shift + ")") : undefined,
        ...(vertical ? {
            left: 0, right: 0, top: start + "%", height: size + "%", minHeight: 2,
        } : {
            top: 0, bottom: 0, left: start + "%", width: size + "%", minWidth: 2,
        }),
    }} />
    </div>;
}
