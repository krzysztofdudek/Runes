---
id: typescript-css-module-import-edge
language: typescript
category: import
expectation: edge
cites: "Vite, CSS Modules; webpack css-loader, modules; case 99 of the CSS research (stylesheets design)"
---

## Rule

A CSS Modules import binds the class names of the stylesheet to an object. The specifier names the file as written, `.module.css` included.

## Files

```css path=r/styles/a.module.css
.a { color: red; }
```

```ts path=r/app/m.ts
import s from "../styles/a.module.css";
export const c = s.a;
```

## Expect

- r/app/m.ts:1 -> node:styles
