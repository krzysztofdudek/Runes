---
id: html-form-action-silence
language: html
category: usage-site
expectation: silence
cites: "HTML 4.10.3"
---

## Rule

`action` is an address of a server.

## Files

```html path=r/app/index.html
<form action="../b/p.html"></form>
```

```html path=r/b/p.html
<p>x</p>
```

## Expect

- silence
