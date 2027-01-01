import {
    useCallback,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
    getRegistrationElement,
    normalizeWidgetRegistration,
    registerWidgetInMap,
    unregisterWidgetFromMap,
} from '@provenance-widgets/core';
import ProvenanceContext from "./ProvenanceContext.js";
import { TemporalViewProvider } from "./TemporalViewContext.js";
import { CrossFilterProvider } from "../shared/contexts/CrossFilterContext.js";

const ProvenanceProvider = ({ children, crossFilter = false }) => {
    const reactId = useId();
    const tooltipId = useMemo(
        () => `provenance-widget-tooltip-${reactId.replace(/:/g, '')}`,
        [reactId]
    );
    const [registeredComponents, setRegisteredComponents] = useState(new Map())
    const [widgetRegistrations, setWidgetRegistrations] = useState(new Map())
    const widgetRegistrationsRef = useRef(widgetRegistrations);
    const [widgetColors, setWidgetColors] = useState({})
    const [revertedValues, setRevertedValues] = useState({})
    const [activeTooltip, setActiveTooltip] = useState(null);
    const sessionRegistryRef = useRef(new Map());
    const session = useMemo(() => ({
        has: key => sessionRegistryRef.current.get(key)?.shown === true,
        isAccepted: key => sessionRegistryRef.current.get(key)?.accepted === true,
        register: key => {
            const state = sessionRegistryRef.current.get(key);
            if (state?.shown) return false;
            sessionRegistryRef.current.set(key, {
                shown: true,
                accepted: state?.accepted === true,
            });
            return true;
        },
        accept: key => {
            const state = sessionRegistryRef.current.get(key) ?? {
                shown: true,
                accepted: false,
            };
            state.shown = true;
            state.accepted = true;
            sessionRegistryRef.current.set(key, state);
            return true;
        },
    }), []);

    const unregisterWidget = useCallback((id, expectedRegistration) => {
        const currentRegistrations = widgetRegistrationsRef.current;
        const registration =
            expectedRegistration ?? currentRegistrations.get(id);
        const nextRegistrations = unregisterWidgetFromMap(
            currentRegistrations,
            id,
            expectedRegistration
        );
        if (nextRegistrations === currentRegistrations) return false;

        widgetRegistrationsRef.current = nextRegistrations;
        setWidgetRegistrations(nextRegistrations);
        setRegisteredComponents(previous => {
            if (
                !(previous instanceof Map) ||
                previous.get(id) !== registration?.provenance
            ) {
                return previous;
            }
            const next = new Map(previous);
            next.delete(id);
            return next;
        });
        return true;
    }, []);

    const registerWidget = useCallback(registration => {
        const normalized = normalizeWidgetRegistration(registration);
        const nextRegistrations = registerWidgetInMap(
            widgetRegistrationsRef.current,
            normalized
        );
        widgetRegistrationsRef.current = nextRegistrations;
        setWidgetRegistrations(nextRegistrations);

        setRegisteredComponents(previous => {
            const next = previous instanceof Map
                ? new Map(previous)
                : new Map();
            next.set(normalized.id, normalized.provenance);
            return next;
        });

        return () => unregisterWidget(normalized.id, normalized);
    }, [unregisterWidget]);

    const notifyWidget = useCallback(id => {
        const registration = widgetRegistrationsRef.current.get(id);
        if (!registration) return false;

        const nextRegistrations = new Map(widgetRegistrationsRef.current);
        widgetRegistrationsRef.current = nextRegistrations;
        setWidgetRegistrations(nextRegistrations);
        setRegisteredComponents(previous => {
            const next = previous instanceof Map
                ? new Map(previous)
                : new Map();
            next.set(id, registration.provenance);
            return next;
        });
        return true;
    }, []);

    const getWidgetRegistration = useCallback(
        id => widgetRegistrationsRef.current.get(id),
        []
    );

    const restoreWidgetValue = useCallback(
        (id, value, source = "history") => {
            const registration = widgetRegistrationsRef.current.get(id);
            if (!registration) return false;
            return registration.setValue(value, source) !== false;
        },
        []
    );

    const focusWidget = useCallback(id => {
        const registration = widgetRegistrationsRef.current.get(id);
        if (!registration) return false;
        if (typeof registration.focus === "function") {
            registration.focus();
            return true;
        }
        const element = getRegistrationElement(registration);
        if (!element) return false;
        element.focus?.();
        element.scrollIntoView?.({ behavior: "smooth", block: "center" });
        return true;
    }, []);

    const getPosition = useCallback((event) => {
        const source = event?.nativeEvent ?? event;
        if (Number.isFinite(source?.clientX) && Number.isFinite(source?.clientY)) {
            const viewportWidth = typeof window === 'undefined' ? Infinity : window.innerWidth;
            const viewportHeight = typeof window === 'undefined' ? Infinity : window.innerHeight;
            const panel = event.currentTarget?.closest?.('.pw-clipped-menu');
            if (panel) {
                const { left, right, top, bottom } = panel.getBoundingClientRect();
                const rightSpace = viewportWidth - right - 24;
                const leftSpace = left - 24;
                const flipX = rightSpace < 240 && leftSpace > rightSpace;
                const space = flipX ? leftSpace : rightSpace;
                if (space >= 160) return {
                    left: flipX ? left - 12 : right + 12,
                    top: source.clientY + (source.clientY > viewportHeight / 2 ? 12 : -12),
                    maxWidth: Math.min(space, 420),
                    flipX, flipY: source.clientY > viewportHeight / 2,
                };
                // On narrow screens place details outside the list vertically.
                const above = top > viewportHeight - bottom;
                const maxWidth = Math.min(420, viewportWidth - 24);
                return {
                    left: Math.max(12, Math.min(left, viewportWidth - maxWidth - 12)),
                    top: above ? top - 8 : bottom + 8,
                    maxWidth, flipX: false, flipY: above,
                };
            }
            return {
                maxWidth: undefined,
                left: Math.min(source.clientX + 10, viewportWidth - 12),
                top: Math.min(source.clientY + 10, viewportHeight - 12),
                flipX: source.clientX > viewportWidth / 2,
                flipY: source.clientY > viewportHeight / 2,
            };
        }

        const rect = event?.currentTarget?.getBoundingClientRect?.();
        return rect
            ? {
                left: rect.right + 10,
                top: rect.top + (rect.height / 2),
                flipX: false,
                flipY: false,
            }
            : { left: 10, top: 10, flipX: false, flipY: false };
    }, []);

    const showTooltip = useCallback((content, event) => {
        if (!content) return;
        setActiveTooltip({ content, ...getPosition(event) });
    }, [getPosition]);

    const moveTooltip = useCallback((event, content) => {
        const position = getPosition(event);
        setActiveTooltip(current => current
            ? {
                ...current,
                ...(content ? { content } : {}),
                ...position,
            }
            : content
                ? { content, ...position }
                : current
        );
    }, [getPosition]);

    const hideTooltip = useCallback(() => {
        setActiveTooltip(null);
    }, []);

    useEffect(() => {
        document.addEventListener('pointerdown', hideTooltip);
        window.addEventListener('blur', hideTooltip);
        return () => {
            document.removeEventListener('pointerdown', hideTooltip);
            window.removeEventListener('blur', hideTooltip);
        };
    }, [hideTooltip]);

    const tooltip = useMemo(() => ({
        id: tooltipId,
        show: showTooltip,
        move: moveTooltip,
        hide: hideTooltip,
    }), [tooltipId, showTooltip, moveTooltip, hideTooltip]);

    const value = useMemo(() => ({
        tooltipId,
        tooltip,
        state: {
            registeredComponents,
            widgetRegistrations,
            widgetColors,
            revertedValues,
        },
        actions: {
            setRegisteredComponents,
            registerWidget,
            unregisterWidget,
            notifyWidget,
            getWidgetRegistration,
            restoreWidgetValue,
            focusWidget,
            setWidgetColors,
            setRevertedValues,
        },
        session,
    }), [
        tooltipId,
        tooltip,
        registeredComponents,
        widgetRegistrations,
        widgetColors,
        revertedValues,
        registerWidget,
        unregisterWidget,
        notifyWidget,
        getWidgetRegistration,
        restoreWidgetValue,
        focusWidget,
        session,
    ])

    return (
        <ProvenanceContext.Provider value={value}>
            <TemporalViewProvider crossFilter={crossFilter}>
                {enabled => <CrossFilterProvider enabled={enabled} registrations={widgetRegistrations}>{children}</CrossFilterProvider>}
            </TemporalViewProvider>
            {activeTooltip && typeof document !== 'undefined' && createPortal(
                <div
                    id={tooltipId}
                    role="tooltip"
                    data-provenance-widget-tooltip="true"
                    style={{
                        position: 'fixed',
                        left: activeTooltip.left,
                        top: activeTooltip.top,
                        zIndex: 3000,
                        whiteSpace: 'pre-line',
                        textAlign: 'left',
                        width: 'max-content',
                        maxWidth: activeTooltip.maxWidth ?? 'min(420px, calc(100vw - 24px))',
                        ...(activeTooltip.maxWidth && { boxSizing: 'border-box', overflowWrap: 'anywhere' }),
                        padding: '10px',
                        borderRadius: '5px',
                        color: 'var(--text-color, #212529)',
                        backgroundColor: 'var(--surface-100, #f8f9fa)',
                        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)',
                        pointerEvents: 'none',
                        transform: `translate(${activeTooltip.flipX ? '-100%' : '0'}, ${activeTooltip.flipY ? '-100%' : '0'})`,
                    }}
                >
                    {activeTooltip.content}
                </div>,
                document.body
            )}
        </ProvenanceContext.Provider>
    )
}

export default ProvenanceProvider
