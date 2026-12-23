---
id: html-base-root-silence
language: html
category: trap
expectation: silence
cites: "Angular, deployment"
---

## Rule

`<base href="/">` without Vite: the server decides what `/` is, so the file beside the page is not certain.

## Files

```html path=r/app/index.html
<base href="/">
<img src="x.png">
```

```asset path=r/app/x.png
x
```

## Expect

- silence
- r/app/index.html:2 answers absent unfollowed
