---
id: html-no-directory-index-for-script-silence
language: html
category: trap
expectation: silence
cites: "HTML 8.1.5"
---

## Rule

A folder is never a target: what a server answers for it is its own setting.

## Files

```html path=r/app/index.html
<script type="module" src="../b/"></script>
```

```js path=r/b/index.js
export const a = 1;
```

## Expect

- silence
- r/app/index.html:1 answers absent unfollowed
