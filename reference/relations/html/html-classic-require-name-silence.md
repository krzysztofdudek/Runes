---
id: html-classic-require-name-silence
language: html
category: trap
expectation: silence
cites: "HTML 8.1.5"
---

## Rule

A page does not say which loader gives it `require`, so a name is not followed.

## Files

```html path=r/app/index.html
<script>
require("electron");
</script>
```

```javascript path=r/app/electron.js owner=own
export const a = 1;
```

## Expect

- silence
- r/app/index.html:2 answers absent unfollowed
