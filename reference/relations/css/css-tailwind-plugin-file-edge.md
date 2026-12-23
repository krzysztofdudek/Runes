---
id: css-tailwind-plugin-file-edge
language: css
category: import
expectation: edge
cites: "tailwindcss 4.3.5, compile.ts"
---

## Rule

`@plugin` with a path takes the script, with an ending added.

## Files

```ts path=r/plug/p.ts
export default {};
```

```css path=r/app/m.css
@plugin "../plug/p";
```

## Expect

r/app/m.css:1 -> node:plug
