---
id: typescript-tsconfig-extends-parent-directory-package-field-edge
language: typescript
category: import
expectation: edge
cites: "tsc 6.0.3 and 7.1.2 read the `tsconfig` field of the package.json of the directory `extends` `..` names"
---

## Rule

The `tsconfig` field of the package.json of the directory `..` names comes before its tsconfig.json.

## Files

```json path=r/package.json
{"tsconfig": "./b.json"}
```

```json path=r/b.json
{"compilerOptions": {"paths": {"@x/*": ["./lib/*"]}}}
```

```json path=r/tsconfig.json
{"compilerOptions": {"paths": {"@x/*": ["./other/*"]}}}
```

```json path=r/p/tsconfig.json
{"extends": ".."}
```

```ts path=r/lib/m.ts
export const m = 1;
```

```ts path=r/other/m.ts
export const m = 1;
```

```ts path=r/p/use.ts
import { m } from '@x/m';
```

## Expect

- r/p/use.ts:1 -> node:lib
