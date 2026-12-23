---
id: less-import-tilde-name-beside-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

A name alone behind `~` is written for a package. No tool takes the file of that name beside the sheet.

## Files

```less path=app/m.less
@import "~a";
```

```less path=app/a.less
.a { top: 0 }
```

## Expect

silence
app/m.less:1 answers absent outside
