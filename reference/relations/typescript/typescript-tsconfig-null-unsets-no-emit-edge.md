---
id: typescript-tsconfig-null-unsets-no-emit-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.0.2 write their output so"
---

## Rule

A config that sets `noEmit` to `null` writes output again, so `dist/index.js` comes from `src/index.ts`.

## Files

```json path=package.json
{"private":true,"workspaces":["packages/*"]}
```

```json path=packages/core/package.json
{"name":"@acme/core","main":"./dist/index.js"}
```

```json path=tsconfig.base.json
{"compilerOptions":{"rootDir":"./packages/core/src","outDir":"./packages/core/dist","noEmit":true}}
```

```json path=packages/core/tsconfig.json
{"extends":"../../tsconfig.base.json","compilerOptions":{"noEmit":null}}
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

- packages/app/use.ts:1 -> node:src
