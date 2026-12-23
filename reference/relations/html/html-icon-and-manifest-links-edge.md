---
id: html-icon-and-manifest-links-edge
language: html
category: import
expectation: edge
cites: "HTML 4.6.8.9, 4.6.8.11"
---

## Rule

An icon and a manifest are files the page loads.

## Files

```html path=r/app/index.html
<link rel="shortcut icon" href="../b/i.ico">
<link rel="manifest" href="../b/m.json">
```

```asset path=r/b/i.ico
x
```

```asset path=r/b/m.json
x
```

## Expect

- r/app/index.html:1 -> node:b
- r/app/index.html:2 -> node:b
