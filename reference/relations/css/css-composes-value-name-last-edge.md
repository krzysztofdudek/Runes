---
id: css-composes-value-name-last-edge
language: css
category: import
expectation: edge
cites: "css-loader 7.1.5 and Vite 8.4.5, run"
---

## Rule

`composes … from v` reads the last `@value v` of the sheet, wherever it stands.

## Files

```css path=r/base/a.module.css
.x { top: 0 }
```

```css path=r/other/b.module.css
.x { top: 0 }
```

```css path=r/app/m.module.css
@value v: "../other/b.module.css";
.b { composes: x from v; }
@value v: "../base/a.module.css";
```

## Expect

r/app/m.module.css:2 -> node:base
