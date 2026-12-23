---
id: html-custom-element-usage-silence
language: html
category: usage-site
expectation: silence
cites: "HTML 4.13.4"
---

## Rule

A custom element does not say which file defines it.

## Files

```html path=r/app/index.html
<x-card></x-card>
```

```js path=r/b/card.js
customElements.define("x-card", class extends HTMLElement {});
```

## Expect

- silence
