import {
    DEF_TIME_METHOD,
    DEF_EVENT_LIMIT,
    DEF_TIME_LIMIT,
    DEF_ZOOM_MODES,
    DEF_ZOOM_TYPE,
    DEF_ZOOM_VIS,
} from "../../shared/defaults.js";
import { strategyConfig, isCompositeView } from "../../composite.js";

const unique = values => Array.from(new Set(values));

const normLimit = (value, fallback) => {
    const threshold = Number(value ?? fallback);
    return Number.isFinite(threshold) && threshold > 0
        ? Math.max(1, Math.floor(threshold))
        : fallback;
};

export const timeZoomConfig = scalability => {
    const temporalView = strategyConfig(scalability, "temporal_view", "zoom_in");
    const strategy = temporalView?.strategy ?? DEF_TIME_METHOD;
    const options = temporalView?.zoom_in_options ?? {};
    const configuredModes = Array.isArray(options.modes)
        ? unique(options.modes)
        : DEF_ZOOM_MODES;
    const modes = configuredModes.filter(value =>
        DEF_ZOOM_MODES.includes(value)
    );
    const visibility = options.visibility === "after-threshold" || options.visibility === "after-trigger"
        ? "after-trigger"
        : options.visibility === "off" ? "off" : DEF_ZOOM_VIS;
    const triggerType = options.trigger?.type === "time"
        ? "time"
        : DEF_ZOOM_TYPE;
    const defaultLimit = triggerType === "time"
        ? DEF_TIME_LIMIT
        : DEF_EVENT_LIMIT;

    return {
        enabled: strategy === "zoom_in",
        modes: modes.length > 0 ? modes : DEF_ZOOM_MODES,
        visibility: isCompositeView(scalability) && visibility === "after-trigger" ? DEF_ZOOM_VIS : visibility,
        trigger: {
            type: triggerType,
            threshold: normLimit(
                options.trigger?.threshold,
                defaultLimit
            ),
            auto_zoom: options.trigger?.auto_zoom === true,
            ...(isCompositeView(scalability) ? { on_enable: true } : {}),
        },
    };
};
