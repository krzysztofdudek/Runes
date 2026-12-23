---
id: less-vue-style-src-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, Less in other files"
---

## Rule

A `<style lang="less">` with a `src` and nothing inside stands for its stylesheet.

## Files

```vue path=r/app/x.vue
<template><p /></template>
<style lang="less" src="../lib/a.less"></style>
```

```less path=r/lib/a.less
.x { color: red; }
```

## Expect

- r/app/x.vue:2 -> node:lib
