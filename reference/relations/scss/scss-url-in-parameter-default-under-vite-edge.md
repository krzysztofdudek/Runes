---
id: scss-url-in-parameter-default-under-vite-edge
language: scss
category: import
expectation: edge
cites: "Vite 8 with sass-embedded"
---

## Rule

Vite reads the url() a parameter has as its default from the file that declares the mixin.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@use "../lib/a";
.u { @include a.m; }
```

```scss path=lib/_a.scss
@mixin m($u: url(i.png)) { b: $u; }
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
