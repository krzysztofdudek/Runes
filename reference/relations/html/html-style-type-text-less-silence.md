---
id: html-style-type-text-less-silence
language: html
category: trap
expectation: silence
cites: "docs/languages/less.md, Left out"
---

## Rule

A `<style type="text/less">` in a page gives no view: only Less running in the browser reads it.

## Files

```html path=r/app/index.html
<style type="text/less">
@import "../b/s.less";
</style>
```

```less path=r/b/s.less
.x { color: red; }
```

## Expect

- silence
