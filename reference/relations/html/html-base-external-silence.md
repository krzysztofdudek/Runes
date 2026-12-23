---
id: html-base-external-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.2.3"
---

## Rule

A base with a scheme leads outside the repository.

## Files

```html path=r/app/index.html
<base href="https://x.y/">
<img src="b/x.png">
```

```asset path=r/app/b/x.png
x
```

## Expect

- silence
- r/app/index.html:2 answers absent outside
