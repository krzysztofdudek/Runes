---
id: typescript-tsconfig-extends-directory-path-silence
language: typescript
category: import
expectation: silence
cites: "tsc 6.0.3 and 7.1.2: error TS6053, File not found"
---

## Rule

A relative `extends` names a file, with or without `.json`; a directory holding a tsconfig.json is not found.

## Files

```json path=base/tsconfig.json
{"compilerOptions": {"paths": {"@x/*": ["./lib/*"]}}}
```

```json path=p/tsconfig.json
{"extends": "../base"}
```

```ts path=base/lib/m.ts
export const m = 1;
```

```ts path=p/use.ts
import { m } from '@x/m';
```

## Expect

- silence
