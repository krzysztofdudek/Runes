---
id: less-import-nested-relative-to-importer-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

Less loads the file an `@import` names.

## Files

```less path=app/m.less
@import "d/b";
```

```less path=app/d/b.less
@import "c";
```

```less path=app/d/c.less
.a { top: 0 }
```

```less path=app/c.less
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:d
app/m.less:1 answers resolved app/d/b.less
app/d/b.less:1 answers resolved app/d/c.less
