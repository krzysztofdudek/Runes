---
id: html-importmap-cdn-value-silence
language: html
category: builtin
expectation: silence
cites: "HTML 8.1.5.2"
---

## Rule

A value with a scheme is outside the repository.

## Files

```html path=r/app/index.html
<script type="importmap">{"imports":{"vue":"https://unpkg.com/vue"}}</script>
<script type="module">
import "vue";
</script>
```

## Expect

- silence
- r/app/index.html:3 answers absent outside
