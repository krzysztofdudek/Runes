---
id: scss-dependency-and-load-path-silence
language: scss
category: trap
expectation: silence
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

Where a declared dependency has the file, Vite and webpack take it before a load path.

## Files

```ts path=vite.config.ts
export default { css: { preprocessorOptions: { scss: { loadPaths: ["lp"] } } } };
```

```scss path=app/m.scss
@use "ext/a";
```

```json path=package.json
{"dependencies":{"ext":"1"}}
```

```scss path=lp/ext/_a.scss
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence
