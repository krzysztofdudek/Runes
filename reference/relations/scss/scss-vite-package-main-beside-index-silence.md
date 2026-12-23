---
id: scss-vite-package-main-beside-index-silence
language: scss
category: trap
expectation: silence
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

Vite reads no main of a package, and webpack reads it before the index.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@use "@x/base";
```

```json path=package.json
{"workspaces":["packages/*"]}
```

```json path=packages/base/package.json
{"name":"@x/base","main":"i.scss"}
```

```scss path=packages/base/i.scss
```

```scss path=packages/base/_index.scss
```

## Expect

- app/m.scss:1 answers ambiguous packages/base/_index.scss, packages/base/i.scss
- silence
