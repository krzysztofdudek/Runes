---
id: less-url-variable-silence
language: less
category: dynamic
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A variable in the address can be replaced from outside the sheet.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
@path: "../img";
.x { a: url("@{path}/a.png") }
```

## Expect

silence
r/app/m.less:2 answers absent unfollowed
