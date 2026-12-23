---
id: html-root-absolute-no-tool-silence
language: html
category: trap
expectation: silence
cites: "URL Standard 4.4"
---

## Rule

Outside a Vite project only the server knows what `/` is.

## Files

```html path=r/app/index.html
<img src="/b/x.png">
```

```asset path=b/x.png
x
```

## Expect

- silence
- r/app/index.html:1 answers absent unfollowed
