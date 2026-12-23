---
id: css-import-workspace-exports-subpath-edge
language: css
category: import
expectation: edge
cites: "Vite 8.4.5, webpack 5.114.2"
---

## Rule

A path listed in exports names its target.

## Files

```json path=packages/ui/package.json
{"name": "@acme/ui", "exports": {"./b.css": "./src/b.css"}}
```

```css path=packages/ui/src/b.css
.a { top: 0 }
```

```css path=packages/app/m.css
@import "@acme/ui/b.css";
```

## Expect

packages/app/m.css:1 -> node:src
