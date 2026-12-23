---
id: less-url-remote-silence
language: less
category: builtin
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

`//` at the start of an address opens no comment and leaves the repository.

## Files

```less path=r/app/m.less
.x { a: url(//cdn/a.png) }
```

## Expect

silence
r/app/m.less:1 answers absent outside
