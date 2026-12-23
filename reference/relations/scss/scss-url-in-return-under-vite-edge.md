---
id: scss-url-in-return-under-vite-edge
language: scss
category: import
expectation: edge
cites: "Vite 8 with sass-embedded"
---

## Rule

Vite reads a url() after @return from the file of the function, not from the one that calls it.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@use "../lib/a";
.u { b: a.f(); }
```

```scss path=lib/_a.scss
@function f() { @return url(i.png); }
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
