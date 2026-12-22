---
id: typescript-css-inline-query-edge
language: typescript
category: import
expectation: edge
cites: "Vite, Static asset handling and CSS (?inline); case 100 of the CSS research (stylesheets design)"
---

## Rule

A query after the specifier, `?inline`, tells the bundler how to give the file back. The file is the one before the `?`.

## Files

```css path=r/styles/a.css
.a { color: red; }
```

```ts path=r/app/m.ts
import c from "../styles/a.css?inline";
export const t = c;
```

## Expect

- r/app/m.ts:1 -> node:styles
