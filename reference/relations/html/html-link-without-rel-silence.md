---
id: html-link-without-rel-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.2.4"
---

## Rule

A link without `rel` loads nothing.

## Files

```html path=r/app/index.html
<link href="../b/s.css">
```

```css path=r/b/s.css
.x { color: red; }
```

## Expect

- silence
