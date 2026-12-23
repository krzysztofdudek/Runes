---
id: scss-vite-alias-edge
language: scss
category: import
expectation: edge
cites: "Vite 8.4.5; Mastodon"
---

## Rule

An alias of Vite takes a Sass load.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { resolve: { alias: { '@': path.resolve(__dirname, 'src') } } };
```

```scss path=app/m.scss
@use "@/styles/x";
```

```scss path=src/styles/x.scss
```

## Expect

- app/m.scss:1 -> node:styles
