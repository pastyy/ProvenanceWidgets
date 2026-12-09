# Blur

`"blur"` groups existing provenance marks in the display while retaining the
source history and the original widgets' restore controls.

| Widget | View | Setting | Effect |
| --- | --- | --- | --- |
| SingleSlider | `aggregate_view` | `blur_options.blur` | Bin width in slider units. Zero shows the exact-value bars. |
| CheckboxGroup | `temporal_view` | `blur_options.threshold` | Bin width on the history axis, in interactions or seconds. Each option shows one block per occupied bin. |

```js
const sliderScalability = {
    aggregate_view: { strategy: "blur", blur_options: { blur: 5 } },
};

const checkboxScalability = {
    temporal_view: { strategy: "blur", blur_options: { threshold: 3 } },
};
```

A slider bin counts interactions within its value range. Its latest
interaction supplies the exact value restored on click, and the bin uses
that value's original aggregate recency color.
Checkbox tracks use aligned bins and leave completely empty bins blank.
Checked observations in the same bin share a block, including ones
separated by unchecked observations. When space allows, a block shows its
count. As with the original checkbox timeline, each option's latest block
uses the native orange recency scale and earlier blocks are grey. A click restores the latest
matching observation at or before the clicked position within the bin, or
the bin's first observation if the click comes earlier.

[blurDefaults.js](./blurDefaults.js) configures the PW defaults for these
two views. An explicit view configuration takes precedence. Rebuild PW
after adjusting the defaults in a linked checkout.

Run `node playground/blur-smoothing/serve.mjs` from the repository root to
try both views.
