---
id: scss-import-css-in-partial-beside-next-silence
language: scss
category: trap
expectation: silence
cites: "Vite 8, Next.js 16"
---

## Rule

Next.js reads a plain @import of a partial from the starting sheet, so with both tools the file is not known.

## Files

```ts path=vite.config.ts
export default {};
```

```js path=next.config.mjs
export default {};
```

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/_a.scss
@import "./b.css";
```

```css path=lib/b.css
```

```css path=app/b.css
```

## Expect

- app/m.scss:1 -> node:lib
- lib/_a.scss:1 answers absent unfollowed
