---
id: less-import-folder-missing-field-index-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

webpack passes over a field that names no file and takes the index of the folder. Less alone and Vite find nothing, which contradicts nobody.

## Files

```less path=app/m.less
@import "../lib";
```

```json path=lib/package.json
{ "less": "gone.less", "style": "gone.css" }
```

```less path=lib/index.less
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:lib
app/m.less:1 answers resolved lib/index.less
