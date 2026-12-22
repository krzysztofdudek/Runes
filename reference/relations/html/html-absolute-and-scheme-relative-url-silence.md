---
id: html-absolute-and-scheme-relative-url-silence
language: html
category: builtin
expectation: silence
cites: "URL Standard 4.3"
---

## Rule

An address with a scheme, or with `//` at its start, leads outside the repository.

## Files

```html path=r/app/index.html
<script src="https://cdn.x/a.js"></script>
<img src="//cdn.x/a.png">
```

## Expect

- silence
- r/app/index.html:1 answers absent outside
- r/app/index.html:2 answers absent outside
