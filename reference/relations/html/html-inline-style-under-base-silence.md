---
id: html-inline-style-under-base-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.2.3"
---

## Rule

A style in a page with a `<base href>` counts from the base, which is not followed there.

## Files

```html path=r/index.html
<base href="b/">
<style>a { background: url(x.png) }</style>
```

```asset path=r/x.png
x
```

```asset path=r/b/x.png
x
```

## Expect

- silence
- r/index.html:2 answers absent unfollowed
