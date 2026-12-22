---
id: html-no-extension-added-silence
language: html
category: trap
expectation: silence
cites: "URL Standard 4.4"
---

## Rule

No ending is added to an address.

## Files

```html path=r/app/index.html
<script src="../b/a"></script>
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- silence
- r/app/index.html:1 answers absent unfollowed
