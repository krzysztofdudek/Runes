---
id: less-import-inside-media-edge
language: less
category: nested
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

Less reads every import before it works anything out, so one in a block loads its file too.

## Files

```less path=app/m.less
@media print {
  @import "../lib/a";
}
```

```less path=lib/a.less
.a { top: 0 }
```

## Expect

app/m.less:2 -> node:lib
app/m.less:2 answers resolved lib/a.less
