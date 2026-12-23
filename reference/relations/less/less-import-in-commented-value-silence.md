---
id: less-import-in-commented-value-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
.x { a: 1px, //"q"; @import "../lib/a";
  2px }
```

```less path=lib/a.less
.a { top: 0 }
```

## Expect

silence
