// Strategy entry points preserve the shared scalability API.
export * from "./strategies/binning/index.js";
export * from "./strategies/clipping/index.js";
export * from "./strategies/smoothing/index.js";
export * from "./strategies/zoomin/index.js";

// Shared defaults and strategy-independent aggregate windowing.
export {
    DEF_EVENT_LIMIT,
    DEF_TIME_LIMIT,
    DEF_ZOOM_MODES,
    DEF_ZOOM_TYPE,
    DEF_ZOOM_VIS,
} from "./shared/defaults.js";
export { aggWinConfig } from "./windowing/config.js";
export {
    aggWinLayout,
    scrollOffset,
    windowStart,
} from "./windowing/sliderAggWin.js";
