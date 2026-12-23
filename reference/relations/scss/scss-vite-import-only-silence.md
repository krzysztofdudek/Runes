---
id: scss-vite-import-only-silence
language: scss
category: trap
expectation: silence
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

.import files mean nothing to Vite.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@import "../lib/a";
```

```scss path=lib/_a.scss
```

```scss path=lib/_a.import.scss
```

## Expect

- app/m.scss:1 answers ambiguous lib/_a.import.scss, lib/_a.scss
- silence
