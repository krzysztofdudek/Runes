---
id: scss-vite-folder-beside-partial-silence
language: scss
category: trap
expectation: silence
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

Vite takes the index of the folder where Sass takes the partial.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/_a.scss
```

```scss path=lib/a/_index.scss
```

## Expect

- app/m.scss:1 answers ambiguous lib/_a.scss, lib/a/_index.scss
- silence
