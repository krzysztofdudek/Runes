---
id: html-srcset-data-url-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.8.4.3.10"
---

## Rule

The address of a candidate runs to the next white space, so the comma of a `data:` URL does not part it, and a `data:` URL names no file.

## Files

```html path=r/app/index.html
<img srcset="data:image/png;base64,AA== 1x">
```

## Expect

- silence
