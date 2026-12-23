---
id: less-url-relative-asset-edge
language: less
category: usage-site
expectation: edge
cites: "Less 4.9.1, css-loader 7.1.5, Vite 8.4.5"
---

## Rule

`url()` names the file beside the sheet.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
.x { background: url("../img/a.png"); }
```

## Expect

r/app/m.less:1 -> node:img
