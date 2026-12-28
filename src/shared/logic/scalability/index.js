// Strategy entry points preserve the shared scalability API.
export * from "./strategies/binning/index.js";
export * from "./strategies/clipping/index.js";
export * from "./strategies/smoothing/index.js";
export * from "./strategies/zoomin/index.js";
export * from "./strategies/window/index.js";
export { resolveScalability, strategyConfig, hasStrategy, isCompositeView } from "./composite.js";

export {
    DEF_EVENT_LIMIT,
    DEF_TIME_LIMIT,
    DEF_ZOOM_MODES,
    DEF_ZOOM_TYPE,
    DEF_ZOOM_VIS,
} from "./shared/defaults.js";
