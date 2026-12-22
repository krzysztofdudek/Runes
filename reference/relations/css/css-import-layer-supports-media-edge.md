---
id: css-import-layer-supports-media-edge
language: css
category: import
expectation: edge
cites: "CSS Cascade 5 §2"
---

## Rule

A layer, a condition and media after the address change nothing about which file it names.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import url("../base/a.css") layer(x.y) supports(display: grid) screen and (width >= 1px);
```

## Expect

r/app/m.css:1 -> node:base
