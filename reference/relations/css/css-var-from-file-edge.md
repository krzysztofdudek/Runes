---
id: css-var-from-file-edge
language: css
category: usage-site
expectation: edge
cites: "lightningcss.dev/css-modules"
---

## Rule

`var(--x from "…")` uses the sheet it names.

## Files

```css path=r/base/v.module.css
.x { --c: red }
```

```css path=r/app/m.module.css
.b { color: var(--c from "../base/v.module.css"); }
```

## Expect

r/app/m.module.css:1 -> node:base
