---
id: html-preprocessor-include-comment-silence
language: html
category: trap
expectation: silence
cites: "Apache mod_include"
---

## Rule

A comment without `file=` or `virtual=` is no include of a server.

## Files

```html path=r/app/index.html
<!--#include nav.html-->
```

```html path=r/app/nav.html
<p>x</p>
```

## Expect

- silence
