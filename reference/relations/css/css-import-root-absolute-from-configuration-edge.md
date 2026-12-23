---
id: css-import-root-absolute-from-configuration-edge
language: css
category: import
expectation: edge
cites: "Vite 8.4.5, webpack 5.114.2"
---

## Rule

An address from / starts at the folder of the configuration, not at the nearest package.json.

## Files

```ts path=vite.config.ts
export default {};
```

```css path=s/a.css
.a { top: 0 }
```

```json path=packages/ui/package.json
{"name": "@acme/ui"}
```

```css path=packages/ui/s/a.css owner=nearer
.a { top: 0 }
```

```css path=packages/ui/m.css
@import "/s/a.css";
```

## Expect

packages/ui/m.css:1 -> node:s
