---
id: css-icss-import-edge
language: css
category: import
expectation: edge
cites: "ICSS"
---

## Rule

`:import("…")` uses the sheet it names.

## Files

```css path=r/base/v.css
@value a: red;
@value b: blue;
```

```css path=r/app/m.module.css
:import("../base/v.css") { a: b; }
```

## Expect

r/app/m.module.css:1 -> node:base
