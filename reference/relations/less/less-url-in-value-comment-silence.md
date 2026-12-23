---
id: less-url-in-value-comment-silence
language: less
category: trap
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

`//` opens a comment inside a value too.

## Files

```asset path=r/img/a.png
x
```

```asset path=r/other/b.png
x
```

```asset path=r/third/c.png
x
```

```less path=r/app/m.less
.x { background: url(../img/a.png), //url(../other/b.png),
 url(../third/c.png); }
```

## Expect

r/app/m.less:1 -> node:img
r/app/m.less:2 -> node:third
