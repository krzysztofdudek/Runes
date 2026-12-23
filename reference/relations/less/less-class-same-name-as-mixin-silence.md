---
id: less-class-same-name-as-mixin-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
.button();
```

```less path=lib/b.less
.button { top: 0 }
```

## Expect

silence
