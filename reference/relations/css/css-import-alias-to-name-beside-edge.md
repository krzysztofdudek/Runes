---
id: css-import-alias-to-name-beside-edge
language: css
category: trap
expectation: edge
cites: "Vite 8.4.5, webpack 5.114.2"
---

## Rule

The name an alias gives is read as if it had been written: beside the sheet first.

## Files

```ts path=vite.config.ts
export default { resolve: { alias: { x: 'ui' } } };
```

```json path=packages/ui/package.json
{"name": "ui"}
```

```css path=packages/ui/a.css
.a { top: 0 }
```

```css path=r/app/ui/a.css owner=beside
.a { top: 0 }
```

```css path=r/app/m.css
@import "x/a.css";
```

## Expect

r/app/m.css:1 -> node:beside
