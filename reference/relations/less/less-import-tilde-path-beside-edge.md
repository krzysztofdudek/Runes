---
id: less-import-tilde-path-beside-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

webpack takes the `~` off and looks beside the file before it looks for a package.

## Files

```less path=app/m.less
@import "~a/b";
```

```less path=app/a/b.less
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:a
app/m.less:1 answers resolved app/a/b.less
