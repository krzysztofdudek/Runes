---
id: css-tailwind-plugin-folder-edge
language: css
category: import
expectation: edge
cites: "tailwindcss 4.3.5, its command and its Vite plugin, run"
---

## Rule

`@plugin` with the path of a folder takes its index script.

## Files

```ts path=r/plug/index.ts
export default {};
```

```css path=r/app/m.css
@plugin "../plug";
```

## Expect

r/app/m.css:1 -> node:plug
