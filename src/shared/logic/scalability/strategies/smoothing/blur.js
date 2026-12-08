// The last interaction in each group supplies its recency color.
export function binSliderHistory(interactions, { min, max, blur = 0 }) {
    const width = Number.isFinite(blur) && blur > 0 ? blur : 0;
    const lastBin = width ? Math.max(0, Math.ceil((max - min) / width) - 1) : 0;
    const bins = new Map();

    interactions.forEach(({ value }, index) => {
        if (!Number.isFinite(value) || value < min || value > max) return;

        const bin = width ? Math.min(lastBin, Math.floor((value - min) / width)) : value;
        const lower = width ? min + bin * width : value;
        const upper = width ? Math.min(max, min + (bin + 1) * width) : value;
        const count = (bins.get(bin)?.count ?? 0) + 1;
        bins.set(bin, { lower, upper, count, latest: index, value });
    });

    return [...bins.values()].sort((left, right) => left.lower - right.lower);
}

// Threshold is the maximum size of one display episode. Keep the original
// positions so merging never compresses the interaction axis or crosses a change.
export function mergeSelectionEpisodes(interactions, { threshold = 1 } = {}) {
    const limit = Number.isFinite(threshold) ? Math.max(1, Math.floor(threshold)) : 1;
    const episodes = [];

    interactions.forEach(({ value }, index) => {
        const previous = episodes.at(-1);
        if (previous && Object.is(previous.value, value) && previous.count < limit) {
            previous.count += 1;
            previous.latest = index;
        } else {
            episodes.push({ value, start: index, count: 1, latest: index });
        }
    });

    return episodes;
}

export function checkboxEpisodeRecords(interactions, isSelected, threshold) {
    return mergeSelectionEpisodes(
        interactions.map(({ value }) => ({
            value: Array.isArray(value) && value.some(isSelected),
        })),
        { threshold }
    ).filter(episode => episode.value).map(episode => {
        const next = episode.latest + 1;
        return {
            select: { index: episode.start + 1, time: interactions[episode.start].timestamp },
            unselect: interactions[next]
                ? { index: next + 1, time: interactions[next].timestamp }
                : undefined,
            episode,
        };
    });
}

export function checkboxEpisodeValue(interactions, episode, point, mode) {
    if (mode === "time") {
        for (let index = episode.latest; index > episode.start; index -= 1) {
            if (Date.parse(interactions[index].timestamp) <= point) return interactions[index].value;
        }
        return interactions[episode.start].value;
    }
    const index = Math.min(episode.latest, Math.max(episode.start, Math.floor(point)));
    return interactions[index].value;
}
