---
id: html-base-and-bundler-disagree-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.2.3"
---

## Rule

A bundler passes over `<base>`, so when the base and the folder of the page lead to two files neither is certain.

## Files

```html path=r/app/index.html
<base href="sub/">
<img src="x.png">
```

```asset path=r/app/x.png
x
```

```asset path=r/app/sub/x.png
x
```

## Expect

- silence
- r/app/index.html:2 answers ambiguous r/app/sub/x.png, r/app/x.png
