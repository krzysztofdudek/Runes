---
id: html-base-relative-href-edge
language: html
category: import
expectation: edge
cites: "HTML 2.4.3, 4.2.3"
---

## Rule

An address after `<base href>` counts from the folder the base names.

## Files

```html path=r/index.html
<base href="b/">
<img src="x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- r/index.html:2 -> node:b
