---
id: scss-url-on-load-path-under-vite-silence
language: scss
category: trap
expectation: silence
cites: "Vite 8 with sass-embedded"
---

## Rule

Sass reads a load path itself, so Vite does not move a url() of a partial found there: it reads it from the starting sheet.

## Files

```ts path=vite.config.ts
export default { css: { preprocessorOptions: { scss: { loadPaths: ["./lib"] } } } };
```

```scss path=app/m.scss
@use "a";
```

```scss path=lib/_a.scss
.u { b: url(i.png); }
```

```asset path=lib/i.png
x
```

```asset path=app/i.png
x
```

## Expect

- app/m.scss:1 -> node:lib
- lib/_a.scss:1 answers absent unfollowed
