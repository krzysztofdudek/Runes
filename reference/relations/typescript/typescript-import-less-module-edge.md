---
id: typescript-import-less-module-edge
language: typescript
category: import
expectation: edge
cites: "docs/languages/less.md, Less in other files; case 82 of the Less note"
---

## Rule

A CSS Modules import of a Less file, with a query after the specifier, names the file before the `?`.

## Files

```less path=r/lib/a.module.less
.a { color: red; }
```

```ts path=r/app/x.ts
import s from '../lib/a.module.less?inline';
export const c = s.a;
```

## Expect

- r/app/x.ts:1 -> node:lib
