---
id: css-url-unquoted-edge
language: css
category: usage-site
expectation: edge
cites: "CSS Values 4 §4.5"
---

## Rule

url() without quotes names a file beside the sheet.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
.a { background: url(../img/a.png) }
```

## Expect

r/app/m.css:1 -> node:img
