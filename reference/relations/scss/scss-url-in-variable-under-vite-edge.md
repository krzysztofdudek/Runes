---
id: scss-url-in-variable-under-vite-edge
language: scss
category: import
expectation: edge
cites: "Vite 8 with sass-embedded"
---

## Rule

Vite reads the url() of a variable from the file that writes it, wherever the variable is used.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@use "../lib/a";
.u { b: a.$x; }
```

```scss path=lib/_a.scss
$x: url(i.png);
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
