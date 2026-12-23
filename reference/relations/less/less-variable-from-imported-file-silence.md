---
id: less-variable-from-imported-file-silence
language: less
category: usage-site
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

The name of an imported thing is no use: the import already gives the edge.

## Files

```less path=app/m.less
@import "../lib/a";
.x { c: @v }
```

```less path=lib/a.less
@v: 1;
.m() { .h { top: 0 } }
#lib() { .m() { .h { top: 0 } } }
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:lib
app/m.less:1 answers resolved lib/a.less
