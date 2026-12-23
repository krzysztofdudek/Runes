---
id: scss-import-css-second-in-partial-under-vite-silence
language: scss
category: trap
expectation: silence
cites: "Vite 8 with sass-embedded"
---

## Rule

Vite moves only the first address of an @import. The second counts from the starting sheet.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/_a.scss
@import "./c.css", "./b.css";
```

```css path=lib/b.css
```

```css path=app/b.css
```

## Expect

- app/m.scss:1 -> node:lib
- lib/_a.scss:1 answers absent unfollowed
