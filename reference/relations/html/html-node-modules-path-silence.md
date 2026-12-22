---
id: html-node-modules-path-silence
language: html
category: trap
expectation: silence
cites: "pdf.js and Jellyfin write such paths; a browser reads them as any other path"
---

## Rule

A path through `node_modules/` that the repository does not hold is outside it.

## Files

```html path=r/app/index.html
<link rel="stylesheet" href="../../node_modules/x/x.css">
```

## Expect

- silence
- r/app/index.html:1 answers absent outside
