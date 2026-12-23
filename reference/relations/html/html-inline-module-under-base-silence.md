---
id: html-inline-module-under-base-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.2.3"
---

## Rule

After a `<base href>` no `import` of a page is followed.

## Files

```html path=r/app/index.html
<base href="sub/">
<script type="module">
import "./a.js";
</script>
```

```javascript path=r/app/a.js owner=own
export const a = 1;
```

```javascript path=r/app/sub/a.js
export const a = 1;
```

## Expect

- silence
- r/app/index.html:3 answers absent unfollowed
