---
id: less-import-layer-in-list-edge
language: less
category: trap
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

A comma after `layer(…)` makes it one condition of a list. Less loads its own file and leaves nothing in the output.

## Files

```less path=app/m.less
@import "../lib/x" layer(q), screen;
```

```less path=lib/x.less
.a { top: 0 }
```

```css path=lib/x.css
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:lib
app/m.less:1 answers resolved lib/x.less
