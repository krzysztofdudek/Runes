---
id: typescript-tsconfig-extends-parent-directory-root-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.1.2 resolve `extends` `..` as a directory"
---

## Rule

An `extends` of `..` names the directory above, whose tsconfig.json is the base also when that directory is the repository root.

## Files

```json path=tsconfig.json
{"compilerOptions": {"paths": {"@x/*": ["./lib/*"]}}}
```

```json path=p/tsconfig.json
{"extends": ".."}
```

```ts path=lib/m.ts
export const m = 1;
```

```ts path=p/use.ts
import { m } from '@x/m';
```

## Expect

- p/use.ts:1 -> node:lib
