# Temporal zoom

[Composite rules and combinations](../../COMPOSITE.md) preserve this strategy's
options while allowing it to operate alongside compatible display strategies.

[Source layout](../../../../../README.md)

Sliders support `interactions`, `values`, and `interactions-values` dimensions
through [Chart.js](../../../../../widgets/Chart.js) and its brush helpers.

Automatic interaction/time selections are resolved before plot geometry and marks
are generated. Opening or reopening a Slider with an already-triggered auto-zoom
renders only the selected rows, without first mounting the full history. History
and configuration changes also reconcile the selection before rendering. Full
history data is still used to calculate the trigger, domain, and overview brush.

Switching away from `zoom_in` or disabling a brush removes its selection, overlay,
handles, and D3 state. Re-enabling starts from the current zoom configuration,
without restoring a stale selection. Merely hiding the temporal panel preserves
its selection.

Slider temporal value axes adapt tick density to their measured plot width and
recompute it when the component is resized. Configured `tickStep`/`ticksArray`
remain the candidate ticks, but crowded ticks are omitted while domain endpoints
are retained. The selected-value axis and two-dimensional derived view also use
width-dependent tick spacing; this does not change value snapping or provenance.
The two-dimensional derived view labels only integers inside the selected value
domain; fractional selection boundaries and plotted values remain unchanged.

In Slider time mode, the vertical history brush shows elapsed seconds from the
start of the full history, with regular time ticks between its endpoints. The
blue selected-range axis uses the same time origin and shows the selected elapsed
seconds rather than interaction sequence numbers. Irregularly spaced timestamps
retain their time-proportional positions. Interaction mode keeps interaction ticks.

Manual time selections retain their continuous time boundaries instead of
snapping to record positions, including ranges containing only one record or no
records. Sampling updates preserve historical time bounds; a selection ending at
the latest time follows now while retaining its elapsed-time duration, including
idle sampling updates that replace the last sample without adding a record. A
selected duration of 10 seconds always shows `[now - 10 seconds, now]`, even
without further user interactions.
The selected-range axis and plotted points use those same boundaries. Programmatic
brush synchronization does not emit another user interaction.

All zoom-in time axes label only whole seconds within the displayed time domain.
Fractional selection boundaries and plotted timestamps remain exact rather than
being rounded to match the labels. A domain containing no whole second has no
time ticks.

## Categorical selection widgets

CheckboxGroup, RadioGroup, SingleSelectDropdown, and MultiSelectDropdown use
[catTimeScale.js](../../../../hooks/catTimeScale.js).
They share the slider `temporal_view.zoom_in_options` contract and support `modes: ["interactions"]`; categorical values do not currently have
numeric value or two-dimensional brush semantics.

```jsx
scalability={{
  temporal_view: {
    strategy: "zoom_in",
    zoom_in_options: {
      modes: ["interactions"],
      visibility: "always-shown",
      trigger: {
        type: "interaction",
        threshold: 50,
        auto_zoom: false,
      },
    },
  },
}}
```

Drag directly on the horizontal interaction/time axis to draw a selection.
The temporal bars show that range. Drag the selection to move it, drag its
edges to resize it, or click outside it to clear the selection and restore the
full history. Ticks show interaction positions, or elapsed seconds in time mode.
The brush uses the same colors, opacity, and cursors as the slider brushes.

A historical selection that does not include the latest interaction/time keeps
its actual interaction or elapsed-time bounds when history grows. New interactions
and idle time samples only change the selection's percentage position and width on
the full-history brush; the displayed history and selected-range axis stay fixed.
This also applies to historical selections in SuperProvenance's horizontal brush.
Selections including the latest position keep their existing growth behavior.

With `auto_zoom: true`, non-slider widgets in interaction mode and
SuperProvenance instead recompute the most recent trigger window whenever new
interactions arrive. Both ends advance together, retaining only the trailing
threshold range rather than extending the selection from its initial start.
Equivalent configuration updates alone do not reset the selection. Slider and
time-mode selection behavior is unchanged.

Manual zoom is available immediately by default. There are no threshold-sized
compressed blocks and no automatic reset when another block is reached.
Explicit `visibility: "after-trigger"` and `trigger.auto_zoom` use the same
shared trigger policy as sliders.
`visibility: "off"` disables the brush and displays the full history. The legacy
spellings `always-shown` and `after-threshold` remain supported.
Interaction triggers default to 50; time triggers default to 3600 seconds.
Changing temporal zoom does not filter aggregate statistics.

Clipping is a different strategy: it renders the clipped temporal and aggregate
views without the legacy selection-widget timeline. See [clipping](../clipping/README.md).

After a non-empty zoom selection, a small selected-range axis appears below
the categorical rows. Its bounds follow the brush and its ticks align with the
history tracks above it. It uses the same axis renderer as slider zoom, with
interaction positions or elapsed seconds according to the mode. Clearing the
selection hides this secondary axis. Tick guides extend through the history
rows in CheckboxGroup, RadioGroup, SingleSelectDropdown, and MultiSelectDropdown
so interaction counts line up with the blocks. Slider and InputText axes do not
extend guides into their plots. It does not affect clipping or aggregate views.
Dropdown panels and SuperProvenance reserve the selected-range axis space whenever
their zoom brush is visible, so selecting or clearing a range does not shift the
brush or resize the panel. The reserved area stays blank until a range is selected.

Hovering over the unselected brush area, drawing a selection, moving an existing
selection, and resizing its handles use two-way arrows along the axis: left/right
for horizontal axes and up/down for vertical axes. Hovering over an existing
selection uses the four-way move cursor. Two-dimensional selections are unchanged.

## Implementation

- [config.js](./config.js): modes, visibility, and trigger defaults.
- [autoZoom.js](./autoZoom.js): automatic zoom decisions.
- [historyRange.js](./historyRange.js): preserve historical bounds as the full domain grows.
- [TimeZoomBrush.js](../../../../components/TimeZoomBrush.js): categorical drag selection.
- [CheckZoomAxis.js](../../../../components/CheckZoomAxis.js): selected-range axis.

InputText supports the `interactions` mode through the horizontal Checkbox history
brush. It honors `visibility`, interaction/time triggers, `auto_zoom`, and
`temporalBrush`. Interaction triggers count committed searches and exclude the
baseline and time-sampling records. Standalone time triggers include the baseline and
ignore idle samples, which still extend the displayed time axis.
Text has no numeric value dimension, so `values` and
`interactions-values` do not activate a text brush.
Aggregate zoom-in remains unimplemented; aggregate scrolling is described in
[Aggregate windows](../window/README.md).
