---
id: css-composes-from-file-edge
language: css
category: import
expectation: edge
cites: "composition.md, CSS Modules"
---

## Rule

`composes … from "…"` uses the sheet it names, once however many names it takes.

## Files

```css path=r/base/a.module.css
.x { top: 0 }
.y { left: 0 }
```

```css path=r/app/m.module.css
.b { composes: x y from "../base/a.module.css"; }
```

## Expect

r/app/m.module.css:1 -> node:base
