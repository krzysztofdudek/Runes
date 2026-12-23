---
id: less-import-inline-css-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

Less loads the file an `@import` names.

## Files

```less path=app/m.less
@import (inline) "../lib/a.css";
```

```css path=lib/a.css
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:lib
app/m.less:1 answers resolved lib/a.css
