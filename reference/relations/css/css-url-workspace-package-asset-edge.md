---
id: css-url-workspace-package-asset-edge
language: css
category: usage-site
expectation: edge
cites: "Vite 8.4.5, webpack 5.114.2, esbuild 0.28.2"
---

## Rule

A package of the repository gives the exact file of its folder.

## Files

```json path=packages/ui/package.json
{"name": "@acme/ui"}
```

```asset path=packages/ui/i.png
x
```

```css path=packages/app/m.css
.a { background: url("@acme/ui/i.png") }
```

## Expect

packages/app/m.css:1 -> node:ui
