---
id: less-css-import-inside-rule-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
.x { @import "../lib/a.css"; }
```

```css path=lib/a.css
.a { top: 0 }
```

## Expect

silence
