---
id: typescript-css-side-effect-import-edge
language: typescript
category: import
expectation: edge
cites: "TS Handbook, Modules (side-effect import); Vite, CSS; case 98 of the CSS research (stylesheets design)"
---

## Rule

A side-effect import of a stylesheet, `import "../styles/a.css"`, loads that file. It binds no name, and the specifier is the dependency.

## Files

```css path=r/styles/a.css
.a { color: red; }
```

```ts path=r/app/m.ts
import "../styles/a.css";
```

## Expect

- r/app/m.ts:1 -> node:styles
