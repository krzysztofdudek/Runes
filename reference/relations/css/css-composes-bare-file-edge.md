---
id: css-composes-bare-file-edge
language: css
category: import
expectation: edge
cites: "Vite and webpack, run; against the css-modules README"
---

## Rule

A bare address of `from` is the file beside the sheet.

## Files

```css path=r/app/part/a.module.css
.x { top: 0 }
```

```css path=r/app/m.module.css
.b { composes: x from "part/a.module.css"; }
```

## Expect

r/app/m.module.css:1 -> node:part
