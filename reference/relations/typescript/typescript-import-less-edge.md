---
id: typescript-import-less-edge
language: typescript
category: import
expectation: edge
cites: "docs/languages/less.md, Less in other files; case 81 of the Less note"
---

## Rule

A script that imports a `.less` file depends on it. The file is named as written.

## Files

```less path=r/lib/a.less
.a { color: red; }
```

```ts path=r/app/x.ts
import '../lib/a.less';
```

## Expect

- r/app/x.ts:1 -> node:lib
