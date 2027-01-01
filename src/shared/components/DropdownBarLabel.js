import {
    getBarFillRatio,
    getBarLabelColor,
    ROW_HORIZONTAL_PADDING,
    shouldRenderBarLabelOverlay,
} from "../logic/barAppearance.js";

/**
 * Keeps dropdown text readable when it crosses the end of a provenance bar.
 * The black base label covers the panel background; a clipped white copy
 * covers only the portion backed by a dark bar.
 */
const DropdownBarLabel = ({
    binning,
    value,
    children,
    provenance,
    orientationScheme,
    containerWidth,
    showTimeline,
    disableOverlay = false,
    positionDomain = "interactions",
    colorDomain = "index",
}) => {
    const barLabelColor = showTimeline || disableOverlay
        ? 'black'
        : getBarLabelColor(
            value,
            provenance,
            orientationScheme,
            positionDomain,
            colorDomain
        );
    const barWidth = getBarFillRatio(
        value,
        provenance,
        positionDomain
    ) * containerWidth;
    const whiteOverlayWidth = Math.max(0, barWidth - ROW_HORIZONTAL_PADDING);
    const showOverlay = !binning && shouldRenderBarLabelOverlay({ showTimeline, disableOverlay, barLabelColor, whiteOverlayWidth });

    return (
        <span
            style={{
                display: binning ? 'inline-block' : undefined,
                position: 'relative',
                zIndex: 1,
                pointerEvents: 'none',
                color: 'black',
                whiteSpace: 'nowrap',
                textShadow: binning ? '0 0 2px white, 0 0 2px white' : undefined,
            }}
        >
            {children}
            {showOverlay && (
                    <span
                        aria-hidden="true"
                        style={{
                            position: 'absolute',
                            inset: 0,
                            width: `${whiteOverlayWidth}px`,
                            overflow: 'hidden',
                            color: 'white',
                            whiteSpace: 'nowrap',
                            pointerEvents: 'none',
                        }}
                    >
                        {children}
                    </span>
                )}
        </span>
    );
};

export default DropdownBarLabel;
