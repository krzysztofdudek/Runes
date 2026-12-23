---
id: css-import-workspace-package-style-edge
language: css
category: import
expectation: edge
cites: "Vite 8.4.5, Tailwind 4.3.5"
---

## Rule

A package of the repository gives the stylesheet of its style field.

## Files

```json path=packages/ui/package.json
{"name": "@acme/ui", "style": "ui.css"}
```

```css path=packages/ui/ui.css
.a { top: 0 }
```

```css path=packages/app/m.css
@import "@acme/ui";
```

## Expect

packages/app/m.css:1 -> node:ui
