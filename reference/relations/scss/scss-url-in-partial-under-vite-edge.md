---
id: scss-url-in-partial-under-vite-edge
language: scss
category: import
expectation: edge
cites: "Vite 8 with sass-embedded"
---

## Rule

Vite reads a url() of a partial from the partial.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@use "../lib/a";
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
- lib/_a.scss:1 answers resolved lib/i.png
