---
id: scss-import-url-in-partial-under-vite-silence
language: scss
category: trap
expectation: silence
cites: "Vite 8 with sass-embedded"
---

## Rule

Vite reads this @import of a partial from the starting sheet.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/_a.scss
@import url("./b.scss");
```

```scss path=lib/b.scss
```

## Expect

- app/m.scss:1 -> node:lib
- lib/_a.scss:1 answers absent unfollowed
