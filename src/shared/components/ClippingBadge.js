import { useState } from "react";
import { createPortal } from "react-dom";
import { Tooltip } from "react-tooltip";
import { CLIPPING_BADGE_COLOR, CLIPPING_BADGE_BACKGROUND } from "../logic/clippingBadgeColor.js";

export const FOOTPRINT_TOOLTIP_BACKGROUND = '#495057';
export const FOOTPRINT_TOOLTIP_Z_INDEX = 4000;

export default function ClippingBadge({ target, message, onHoverChange }) {
    const safeTarget = String(target ?? "widget").replace(/[^a-zA-Z0-9_-]/g, "-");
    const tooltipId = `provenance-clipping-tooltip-${safeTarget}`;
    const [hovered, setHovered] = useState(false);
    const handleHover = value => {
        setHovered(value);
        onHoverChange?.(value);
    };

    return (
        <>
            <button
                type="button"
                aria-label={message}
                aria-expanded={hovered}
                onPointerDown={event => event.stopPropagation()}
                onMouseEnter={() => handleHover(true)}
                onMouseLeave={() => handleHover(false)}
                onClick={event => event.stopPropagation()}
                data-provenance-clipping-notice={target}
                data-provenance-chart-target={target}
                data-tooltip-id={tooltipId}
                data-tooltip-content={message}
                style={{
                    position: 'absolute', right: -5, bottom: -5,
                    width: 16, height: 16, padding: 0, borderRadius: '50%',
                    color: CLIPPING_BADGE_COLOR, lineHeight: 0,
                    background: CLIPPING_BADGE_BACKGROUND,
                    border: '2px solid #fff',
                    boxSizing: 'border-box', cursor: 'pointer', zIndex: 2,
                    pointerEvents: 'auto',
                }}
            >
                <svg
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 24 24"
                    width="11"
                    height="11"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                        position: 'absolute', left: '50%', top: '50%',
                        transform: 'translate(-50%, -50%)', display: 'block',
                        pointerEvents: 'none',
                    }}
                >
                    <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="2.5" />
                    <path d="M4 3 20 21" />
                </svg>
            </button>
            {typeof document !== 'undefined' && createPortal(
                <Tooltip
                    id={tooltipId}
                    isOpen={hovered}
                    hidden={!hovered}
                    events={['hover']}
                    clickable={false}
                    place="right"
                    positionStrategy="fixed"
                    delayShow={0}
                    delayHide={0}
                    opacity={1}
                    arrowColor={FOOTPRINT_TOOLTIP_BACKGROUND}
                    style={{
                        zIndex: FOOTPRINT_TOOLTIP_Z_INDEX,
                        backgroundColor: FOOTPRINT_TOOLTIP_BACKGROUND,
                        color: '#fff',
                        fontSize: '90%',
                        fontWeight: 400,
                        lineHeight: 'normal',
                        pointerEvents: 'none',
                    }}
                />,
                document.body
            )}
        </>
    );
}
