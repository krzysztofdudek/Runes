---
id: css-url-query-iefix-edge
language: css
category: usage-site
expectation: edge
cites: "CSS Values 4 §4.5.1"
---

## Rule

A query and a fragment end the name of the file.

## Files

```asset path=r/fonts/a.eot
x
```

```css path=r/app/m.css
.a { src: url("../fonts/a.eot?#iefix") }
```

## Expect

r/app/m.css:1 -> node:fonts
