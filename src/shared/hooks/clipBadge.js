import { useMemo } from "react";
import { activeClipBadge } from "../logic/scalability/strategies/clipping/notice.js";

export default function useClipBadge({ records, scalability, width, mode, showTimeline }) {
    return useMemo(() => activeClipBadge({ records, scalability, width, mode, showTimeline }),
        [records, scalability, width, mode, showTimeline]);
}
