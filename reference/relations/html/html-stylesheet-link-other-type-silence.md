---
id: html-stylesheet-link-other-type-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.2.4"
---

## Rule

A browser does not load a stylesheet of another type.

## Files

```html path=r/app/index.html
<link rel="stylesheet" type="text/plain" href="../b/s.css">
```

```css path=r/b/s.css
.x { color: red; }
```

## Expect

- silence
