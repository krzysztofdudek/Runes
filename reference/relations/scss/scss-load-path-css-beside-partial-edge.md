---
id: scss-load-path-css-beside-partial-edge
language: scss
category: trap
expectation: edge
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

On a load path Sass's own order holds, under Vite too.

## Files

```ts path=vite.config.ts
export default { css: { preprocessorOptions: { scss: { loadPaths: ["lp"] } } } };
```

```scss path=app/m.scss
@use "a";
```

```scss path=lp/_a.scss
```

```css path=lp/a.css
```

## Expect

- app/m.scss:1 answers resolved lp/_a.scss
- app/m.scss:1 -> node:lp
