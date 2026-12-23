---
id: scss-url-in-include-under-vite-edge
language: scss
category: import
expectation: edge
cites: "Vite 8 with sass-embedded"
---

## Rule

Vite reads a url() among the arguments of @include from the file that writes it, not from the one of the mixin.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@use "../use/u";
```

```scss path=use/_u.scss
@use "../lib/a";
.u { @include a.m(url(i.png)); }
```

```scss path=lib/_a.scss
@mixin m($u) { b: $u; }
```

```asset path=use/i.png
x
```

```asset path=lib/i.png
x
```

```asset path=app/i.png
x
```

## Expect

- app/m.scss:1 -> node:use
- use/_u.scss:1 -> node:lib
- use/_u.scss:2 answers resolved use/i.png
