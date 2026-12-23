---
id: html-class-in-stylesheet-silence
language: html
category: usage-site
expectation: silence
cites: "HTML 3.2.6"
---

## Rule

A class declares no file.

## Files

```html path=r/app/index.html
<p class="card">a</p>
```

```css path=r/b/s.css
.card {}
```

## Expect

- silence
