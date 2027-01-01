# provenance

[Source layout](../README.md) · [Project README](../../README.md)

- [`ProvenanceContext.js`](./ProvenanceContext.js): shares provenance state through React.
- [`ProvenanceProvider.js`](./ProvenanceProvider.js): manages widget registration, restored values, colors, and tooltips.
- [`hooks`](./hooks): connects React widgets to core and shared provenance state.

## Cross-filtering

Use **Enable cross filtering** in the Super Widget's Temporal View, or pass
`crossFilter` to `ProvenanceProvider`, to synchronize temporal selections while
dragging. The checkbox is available when the active temporal strategy includes
Zoom In and does not turn it off. Interaction selections use the closed interval between
the source's first and last selected events in the global interaction sequence of
all widgets registered with that provider. Baselines and time samples do not count;
SuperProvenance references the same events rather than adding duplicate events.
Time selections share absolute timestamps. Provider boundaries isolate selections.
Selected time endpoints remain fixed as time samples advance and axes rescale,
including a selection whose end was the current time when it was made. Sampling
updates neither clear the source selection nor release linked selections.

Receiving widgets update their brushes and displayed history without restoring
their current values, recording interactions, or emitting extra user brush events.
Single-event and empty selections remain distinct from unrestricted history.
Clipping still limits what can be displayed; a selection outside that window is
reported separately from a range with no matching interactions. Clearing the
source selection or selecting the complete range releases the linked restriction.

Events are ordered by timestamp. Equal timestamps use observed insertion order
for live events, or stable registration and local record order for imported
histories where the original cross-widget order is unavailable.

## Temporal views

**Open all widget temporal views** opens available Temporal Views in the same
provider, including widgets outside the Super Widget's component list. Unchecking
it closes all views, including ones opened manually. Each provider manages its
own controls, and closing the Super Widget's popup does not reset them.
