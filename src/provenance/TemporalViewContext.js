import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { hasUserProvenance } from "../shared/logic/provenanceButtonState.js";
import ProvenanceContext from "./ProvenanceContext.js";

const TemporalViewContext = createContext(null);

const updateMembership = (ids, id, included) => {
    if (ids.has(id) === included) return ids;
    const next = new Set(ids);
    if (included) next.add(id);
    else next.delete(id);
    return next;
};

export function TemporalViewProvider({ crossFilter, children }) {
    const [{ openAll, manualViews }, setViews] = useState(() => ({ openAll: false, manualViews: new Set() }));
    const [openPanels, setOpenPanels] = useState(() => new Set());
    const [zoomViews, setZoomViews] = useState(() => new Set());
    const [override, setOverride] = useState(null);
    const zoomAvailable = zoomViews.size > 0;
    const crossFilterEnabled = zoomAvailable && override?.configured === crossFilter
        ? override.enabled : crossFilter;

    useEffect(() => {
        setOverride(previous => zoomAvailable && previous?.configured === crossFilter ? previous : null);
    }, [crossFilter, zoomAvailable]);

    const registerZoomView = useCallback(() => {
        const token = Symbol();
        setZoomViews(previous => updateMembership(previous, token, true));
        return () => setZoomViews(previous => updateMembership(previous, token, false));
    }, []);

    const setCrossFilterEnabled = useCallback(enabled => setOverride({ configured: crossFilter, enabled }), [crossFilter]);
    const setOpenAll = useCallback(openAll => setViews(previous => ({
        openAll,
        manualViews: openAll ? previous.manualViews : new Set(),
    })), []);
    const setWidgetOpen = useCallback((id, open) => setViews(previous => {
        const manualViews = updateMembership(previous.manualViews, id, open);
        return manualViews === previous.manualViews ? previous : { ...previous, manualViews };
    }), []);
    const setPanelOpen = useCallback((id, open) => {
        setOpenPanels(previous => updateMembership(previous, id, open));
    }, []);
    const value = useMemo(() => ({
        setCrossFilterEnabled, registerZoomView, openAll, setOpenAll, manualViews, setWidgetOpen, openPanels, setPanelOpen,
    }), [setCrossFilterEnabled, registerZoomView, openAll, setOpenAll, manualViews, setWidgetOpen, openPanels, setPanelOpen]);

    return <TemporalViewContext.Provider value={value}>{children(crossFilterEnabled)}</TemporalViewContext.Provider>;
}

export function useTemporalViewControls(zoomAvailable) {
    const controls = useContext(TemporalViewContext);
    const registerZoomView = controls?.registerZoomView;
    useEffect(() => zoomAvailable ? registerZoomView?.() : undefined, [registerZoomView, zoomAvailable]);
    return controls;
}

export function useWidgetTemporalView(id, legacyEvent) {
    const views = useContext(TemporalViewContext);
    const { state } = useContext(ProvenanceContext);
    const [localOpen, setLocalOpen] = useState(false);
    const { setWidgetOpen, setPanelOpen } = views ?? {};
    const setOpen = useCallback(open => {
        if (setWidgetOpen) setWidgetOpen(id, open);
        else setLocalOpen(open);
    }, [id, setWidgetOpen]);
    const reportPanelOpen = useCallback(open => setPanelOpen?.(id, open), [id, setPanelOpen]);
    useEffect(() => {
        if (!legacyEvent) return;
        const handleToggle = event => {
            if (event.detail?.target === id) setOpen(Boolean(event.detail.open));
        };
        window.addEventListener(legacyEvent, handleToggle);
        return () => {
            window.removeEventListener(legacyEvent, handleToggle);
            setWidgetOpen?.(id, false);
        };
    }, [id, legacyEvent, setOpen, setWidgetOpen]);

    const registration = state.widgetRegistrations.get(id);
    const forcedOpen = Boolean(views?.openAll && registration && registration.visualize !== false && hasUserProvenance(registration.provenance));
    const manualOpen = views ? views.manualViews.has(id) : localOpen;
    return {
        open: forcedOpen || manualOpen,
        forcedOpen,
        setOpen,
        panelOpen: views?.openPanels.has(id) ?? false,
        reportPanelOpen,
    };
}

export function useTemporalDropdownPanel(id, dropdownRef) {
    const view = useWidgetTemporalView(id, "provenance-dropdown-toggle");
    const { open, forcedOpen, reportPanelOpen } = view;
    const wasForcedOpen = useRef(false);
    useEffect(() => {
        if (open) dropdownRef.current?.show?.();
        else if (wasForcedOpen.current) dropdownRef.current?.hide?.();
        wasForcedOpen.current = forcedOpen;
    }, [open, forcedOpen, dropdownRef]);
    useEffect(() => () => reportPanelOpen(false), [reportPanelOpen]);
    return view;
}
