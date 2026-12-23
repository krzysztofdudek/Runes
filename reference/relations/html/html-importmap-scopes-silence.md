---
id: html-importmap-scopes-silence
language: html
category: trap
expectation: silence
cites: "HTML 8.1.5.2"
---

## Rule

A name that `scopes` holds is not followed.

## Files

```html path=r/app/index.html
<script type="importmap">{"imports":{"m":"../c/m.js"},"scopes":{"./":{"m":"../b/m.js"}}}</script>
<script type="module">
import "m";
</script>
```

```javascript path=r/b/m.js
export const a = 1;
```

```javascript path=r/c/m.js
export const a = 1;
```

## Expect

- silence
- r/app/index.html:3 answers absent unfollowed
