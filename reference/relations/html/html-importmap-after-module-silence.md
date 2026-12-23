---
id: html-importmap-after-module-silence
language: html
category: trap
expectation: silence
cites: "HTML 8.1.5.2"
---

## Rule

A map that stands after a module script is not followed.

## Files

```html path=r/app/index.html
<script type="module">
import "m";
</script>
<script type="importmap">{"imports":{"m":"../b/m.js"}}</script>
```

```javascript path=r/b/m.js
export const a = 1;
```

## Expect

- silence
- r/app/index.html:2 answers absent unfollowed
