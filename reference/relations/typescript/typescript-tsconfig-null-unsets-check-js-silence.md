---
id: typescript-tsconfig-null-unsets-check-js-silence
language: typescript
category: import
expectation: silence
cites: "tsc 6.0.3 and 7.0.2 write their output so"
---

## Rule

A config that sets `checkJs` to `null` drops the `allowJs` that `checkJs` implies, so `dist/index.js` does not come from `src/index.js`.

## Files

```json path=package.json
{"private":true,"workspaces":["packages/*"]}
```

```json path=packages/core/package.json
{"name":"@acme/core","main":"./dist/index.js"}
```

```json path=tsconfig.base.json
{"compilerOptions":{"rootDir":"./packages/core/src","outDir":"./packages/core/dist","checkJs":true}}
```

```json path=packages/core/tsconfig.json
{"extends":"../../tsconfig.base.json","compilerOptions":{"checkJs":null}}
```

```js path=packages/core/src/index.js
export const m = 1;
```

```ts path=packages/core/src/other.ts
export const m = 1;
```

```json path=packages/app/package.json
{"name":"@acme/app","dependencies":{"@acme/core":"workspace:*"}}
```

```ts path=packages/app/use.ts
import { m } from '@acme/core';
```

## Expect

- silence
