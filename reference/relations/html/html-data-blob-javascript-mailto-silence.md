---
id: html-data-blob-javascript-mailto-silence
language: html
category: builtin
expectation: silence
cites: "URL Standard 4.4"
---

## Rule

`data:`, `blob:` and `javascript:` name no file, so they are no use at all.

## Files

```html path=r/app/index.html
<img src="data:,x">
<iframe src="javascript:void 0"></iframe>
<img src="blob:x">
```

## Expect

- silence
