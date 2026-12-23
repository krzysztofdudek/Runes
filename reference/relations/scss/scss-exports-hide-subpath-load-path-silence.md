---
id: scss-exports-hide-subpath-load-path-silence
language: scss
category: trap
expectation: silence
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

Vite stops at a path that exports does not list, and webpack goes on to the load path.

## Files

```ts path=vite.config.ts
export default { css: { preprocessorOptions: { scss: { loadPaths: ["lp"] } } } };
```

```scss path=app/m.scss
@use "@x/base/colors";
```

```json path=package.json
{"workspaces":["packages/*"]}
```

```json path=packages/base/package.json
{"name":"@x/base","exports":{".":{"sass":"./i.scss"}}}
```

```scss path=packages/base/i.scss
```

```scss path=lp/@x/base/_colors.scss
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence
