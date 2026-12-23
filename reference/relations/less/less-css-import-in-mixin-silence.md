---
id: less-css-import-in-mixin-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
.m() { @import "../lib/a.css"; }
.m();
```

```css path=lib/a.css
.a { top: 0 }
```

## Expect

silence
