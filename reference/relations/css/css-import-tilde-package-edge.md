---
id: css-import-tilde-package-edge
language: css
category: import
expectation: edge
cites: "css-loader 7.1.5"
---

## Rule

A ~ before a package of the repository is taken off.

## Files

```json path=packages/ui/package.json
{"name": "@acme/ui"}
```

```css path=packages/ui/ui.css
.a { top: 0 }
```

```css path=packages/app/m.css
@import "~@acme/ui/ui.css";
```

## Expect

packages/app/m.css:1 -> node:ui
