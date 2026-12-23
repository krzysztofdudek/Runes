---
id: less-url-space-inside-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A space inside an address without quotes breaks it, as in CSS.

## Files

```asset path="r/img/a b.png"
x
```

```less path=r/app/m.less
.x { a: url( ../img/a b.png ) }
```

## Expect

silence
