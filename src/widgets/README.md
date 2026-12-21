# widgets

[Source layout](../README.md) · [Project README](../../README.md)

- [`AggregateView.js`](./AggregateView.js): shows aggregate provenance across registered widgets.
- [`Chart.js`](./Chart.js): renders aggregate and temporal provenance charts.
- [`Checkbox.js`](./Checkbox.js): renders one checkbox inside a checkbox group.
- [`CheckboxGroup.js`](./CheckboxGroup.js): tracks a group of checkbox selections.
- [`InputText.js`](./InputText.js): tracks committed text input values.
- [`MultiSelectDropdown.js`](./MultiSelectDropdown.js): tracks multiple dropdown selections.
- [`ProvenanceButton.js`](./ProvenanceButton.js): opens a widget's provenance view.
- [`RadioButton.js`](./RadioButton.js): renders one option inside a radio group.
- [`RadioGroup.js`](./RadioGroup.js): tracks one selected radio option.
- [`RangeSlider.js`](./RangeSlider.js): tracks a two-handle numeric range.
- [`SingleSelectDropdown.js`](./SingleSelectDropdown.js): tracks one dropdown selection.
- [`SingleSlider.js`](./SingleSlider.js): tracks one numeric slider value.
- [`SuperProvenanceWidget.js`](./SuperProvenanceWidget.js): coordinates provenance across multiple widgets.
- [`TimelineVis.js`](./TimelineVis.js): renders selection history over time.

`Rectangle2D.js` is an internal two-dimensional brush helper used by `Chart.js`.
Public export spellings are defined in [src/index.ts](../index.ts), including
`Singleslider`, `Rangeslider`, and `Radiobutton`; filenames are not export names.

Aggregate/temporal view selection changes only through the provenance toggle
button, not outside clicks or loss of focus. Dropdown and multiselect panels
can close independently and retain their selected view when reopened. Switching
back to aggregate does not close an already open dropdown panel. Other temporal
panels, including SuperProvenance, stay open until their toggle is clicked again.

Slider temporal charts mount on first open and remain mounted while their panels
are hidden. Closing and reopening preserves interaction/time brushes, value
brushes, rectangle selections, and a manually cleared selection. Existing history
and configuration reset rules still apply.
