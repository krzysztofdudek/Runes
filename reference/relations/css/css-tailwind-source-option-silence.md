---
id: css-tailwind-source-option-silence
language: css
category: dynamic
expectation: silence
cites: "tailwindcss 4.3.5, index.ts"
---

## Rule

`source("…")` of an `@import` names a folder to search, and the address before it is all the statement loads.

## Files

```ts path=r/src/x.ts
export default {};
```

```css path=r/app/m.css
@import "tailwindcss" source("../src");
```

## Expect

silence
r/app/m.css:1 answers absent outside
