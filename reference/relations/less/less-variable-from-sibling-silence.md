---
id: less-variable-from-sibling-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/main.less
@import "a";
@import "b";
```

```less path=app/a.less
.x { c: @v }
```

```less path=app/b.less
@v: 1;
```

## Expect

silence
