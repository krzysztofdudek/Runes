---
id: typescript-tsconfig-extends-two-directories-up-silence
language: typescript
category: import
expectation: silence
cites: "tsc 6.0.3 and 7.1.2: error TS6053, File not found"
---

## Rule

An `extends` of `../..` is a path to a file, and a directory is none: the base is not found, so nothing it would set is read.

## Files

```json path=r/tsconfig.json
{"compilerOptions": {"paths": {"@x/*": ["./lib/*"]}}}
```

```json path=r/p/q/tsconfig.json
{"extends": "../.."}
```

```ts path=r/lib/m.ts
export const m = 1;
```

```ts path=r/p/q/use.ts
import { m } from '@x/m';
```

## Expect

- silence
