---
id: less-import-in-string-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
.x { content: '@import "../lib/a";'; }
```

```less path=lib/a.less
.a { top: 0 }
```

## Expect

silence
