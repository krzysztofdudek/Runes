---
id: scss-vite-css-beside-partial-silence
language: scss
category: trap
expectation: silence
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

Vite takes a.css where Sass takes _a.scss.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/_a.scss
```

```css path=lib/a.css
```

## Expect

- app/m.scss:1 answers ambiguous lib/_a.scss, lib/a.css
- silence
