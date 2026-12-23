---
id: scss-folder-manifest-edge
language: scss
category: import
expectation: edge
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

A folder without an index leads to the sheet its package.json names.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@use "../lib/a";
```

```json path=lib/a/package.json
{"sass":"main.scss","main":"index.js"}
```

```scss path=lib/a/main.scss
```

```scss path=lib/a/other.scss
```

## Expect

- app/m.scss:1 answers resolved lib/a/main.scss
- app/m.scss:1 -> node:a
