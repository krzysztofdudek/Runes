---
id: css-import-workspace-exports-style-condition-edge
language: css
category: import
expectation: edge
cites: "Vite 8.4.5, webpack 5.114.2, Tailwind 4.3.5"
---

## Rule

The style condition of exports names the stylesheet.

## Files

```json path=packages/ui/package.json
{"name": "@acme/ui", "exports": {".": {"style": "./css/ui.css", "default": "./i.ts"}}}
```

```css path=packages/ui/css/ui.css
.a { top: 0 }
```

```ts path=packages/ui/i.ts
export {};
```

```css path=packages/app/m.css
@import "@acme/ui";
```

## Expect

packages/app/m.css:1 -> node:css
