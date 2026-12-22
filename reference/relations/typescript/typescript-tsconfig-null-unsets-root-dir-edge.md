---
id: typescript-tsconfig-null-unsets-root-dir-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.0.2 write their output so"
---

## Rule

A config that sets `rootDir` to `null` maps its output from the config's own directory: `dist/index.js` comes from `index.ts`, and `src/index.ts` goes to `dist/src/`.

## Files

```json path=package.json
{"private":true,"workspaces":["packages/*"]}
```

```json path=packages/core/package.json
{"name":"@acme/core","main":"./dist/index.js"}
```

```json path=tsconfig.base.json
{"compilerOptions":{"rootDir":"./packages/core/src","outDir":"./packages/core/dist"}}
```

```json path=packages/core/tsconfig.json
{"extends":"../../tsconfig.base.json","compilerOptions":{"rootDir":null}}
```

```ts path=packages/core/index.ts
export const m = 1;
```

```ts path=packages/core/src/index.ts
export const m = 1;
```

```json path=packages/app/package.json
{"name":"@acme/app","dependencies":{"@acme/core":"workspace:*"}}
```

```ts path=packages/app/use.ts
import { m } from '@acme/core';
```

## Expect

- packages/app/use.ts:1 -> node:core
