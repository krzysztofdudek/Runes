---
id: css-import-workspace-style-without-ending-edge
language: css
category: import
expectation: edge
cites: "postcss-import 17, Vite 8.4.5, webpack 5.114.2, Tailwind 4.3.5"
---

## Rule

A style field names a stylesheet, and .css is added to it.

## Files

```json path=packages/ui/package.json
{"name": "ui", "style": "css/ui"}
```

```css path=packages/ui/css/ui.css
.a { top: 0 }
```

```css path=packages/ui/index.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "ui";
```

## Expect

r/app/m.css:1 -> node:css
