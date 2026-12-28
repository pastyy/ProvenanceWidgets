import test from "node:test";
import assert from "node:assert/strict";
import { buildFocusSequence, focusRecordKey, interactionKey, resolveFocusSelection, selectFocusPoints } from "./linkedFocus.js";

const stamp = index => new Date(Date.UTC(2026, 0, 1) + index * 1000).toISOString();
const record = (index, kind = "interaction") => ({ timestamp: stamp(index), kind, value: index });
const registrations = histories => new Map(Object.entries(histories).map(([id, data]) => [id, { getProvenance: () => ({ data }) }]));
const selected = (sequence, sourceId, first, last) => resolveFocusSelection({ mode: "interaction", sourceId,
    startKey: interactionKey(sourceId, first), endKey: interactionKey(sourceId, last) }, sequence);
const points = data => {
    let ordinal = 0;
    return data.map((entry, position) => ({ record: { ...entry, focusOrdinal: entry.kind === "interaction" ? ++ordinal : 0 }, position }));
};

test("global closed interaction interval selects w1's third interaction, not its second", () => {
    const data = { w1: [record(0, "baseline"), record(1), record(3), record(5)],
        w2: [record(0, "baseline"), record(2), record(4), record(7)], w3: [record(0, "baseline"), record(6)] };
    const sequence = buildFocusSequence(registrations(data));
    assert.deepEqual(sequence.map(entry => entry.widgetId), ["w1", "w2", "w1", "w2", "w1", "w3", "w2"]);
    const selection = selected(sequence, "w2", 2, 3);
    assert.deepEqual(selectFocusPoints(selection, points(data.w1), "w1").range, [3, 3]);
    assert.deepEqual(selectFocusPoints(selection, points(data.w3), "w3").range, [1, 1]);
    assert.deepEqual(selectFocusPoints(selection, points(data.w2), "w2").range, [2, 3]);
});

test("same-time imported interactions use stable registration and local order; live ties use insertion order", () => {
    const registry = registrations({ first: [record(1), record(1)], second: [record(1), record(1)] });
    assert.deepEqual(buildFocusSequence(registry).map(entry => entry.key), [interactionKey("first", 1), interactionKey("first", 2),
        interactionKey("second", 1), interactionKey("second", 2)]);
    const live = new Map([[interactionKey("second", 2), 0], [interactionKey("first", 2), 1]]);
    const sequence = buildFocusSequence(registry, live);
    assert.deepEqual(sequence.map(entry => entry.key), [interactionKey("first", 1), interactionKey("second", 1),
        interactionKey("second", 2), interactionKey("first", 2)]);
    assert.equal(selectFocusPoints(selected(sequence, "second", 2, 2), points([record(1), record(1)]), "first").state, "empty");
});

test("baseline and samples do not count; categorical select/unselect records are deduplicated", () => {
    const registry = new Map([["category", { provenance: { detailedData: new Map([
        ["a", [{ select: { ...record(0, "baseline"), index: 1 }, unselect: { ...record(1), index: 2 } }]],
        ["b", [{ select: { ...record(1), index: 2 }, unselect: { ...record(2), index: 3 } }]],
        ["c", [{ select: { ...record(2), index: 3 } }]],
    ]) } }], ["numeric", { getProvenance: () => ({ data: [record(0, "baseline"), record(0.5, "sample"), record(1)] }) }]]);
    const sequence = buildFocusSequence(registry);
    assert.equal(sequence.filter(entry => entry.widgetId === "category").length, 2);
    assert.equal(sequence.filter(entry => entry.widgetId === "numeric").length, 1);
});

test("selection identity is anchored across append and projected only after global matching", () => {
    const registry = registrations({ first: [record(1), record(3)], second: [record(2), record(4)] });
    const original = selected(buildFocusSequence(registry), "second", 1, 2);
    registry.set("first", { getProvenance: () => ({ data: [record(1), record(3), record(5)] }) });
    const selection = resolveFocusSelection(original, buildFocusSequence(registry));
    assert.deepEqual(selectFocusPoints(selection, points([record(1), record(3), record(5)]), "first").range, [1, 1]);
    assert.equal(selectFocusPoints(selection, [points([record(1), record(3), record(5)])[2]], "first").state, "empty");
    assert.equal(selectFocusPoints(null, [], "first"), null);
});

test("Super references use the underlying widget record identity without adding sequence entries", () => {
    const sequence = buildFocusSequence(registrations({ first: [record(0, "baseline"), record(1)], second: [record(0, "baseline"), record(2)] }));
    const reference = { widgetId: "first", time: stamp(1), index: 2 };
    assert.equal(focusRecordKey(sequence, "super", reference), interactionKey("first", 1));
    const result = selectFocusPoints(selected(sequence, "first", 1, 1), [{ record: reference, position: 0, end: 1 }], "super");
    assert.deepEqual(result.range, [0, 1]);
});

test("time selection uses absolute timestamps and an explicit empty state", () => {
    const selection = { mode: "time", timeRange: [Date.parse(stamp(2)), Date.parse(stamp(4))] };
    assert.deepEqual(selectFocusPoints(selection, points([record(1), record(3), record(5)]), "first").range, [1, 1]);
    assert.equal(selectFocusPoints(selection, points([record(1)]), "second").state, "empty");
});
