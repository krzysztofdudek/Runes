---
id: less-variable-defined-twice-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/main.less
@import "b";
@import "c";
```

```less path=app/b.less
@v: 1;
```

```less path=app/c.less
@v: 2;
.x { c: @v }
```

## Expect

silence
