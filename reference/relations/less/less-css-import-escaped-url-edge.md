---
id: less-css-import-escaped-url-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

Behind `~` inside `url()` the address loses its quotes and stays an address.

## Files

```less path=app/m.less
@import url(~"../lib/a.css");
```

```css path=lib/a.css
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:lib
app/m.less:1 answers resolved lib/a.css
