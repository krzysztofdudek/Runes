---
id: less-import-vue-style-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, Less in other files"
---

## Rule

A `<style lang="less">` of a Vue component is read as Less, from the folder of the component, on its own line.

## Files

```vue path=r/app/x.vue
<style lang="less">
@import "../lib/a";
</style>
```

```less path=r/lib/a.less
.x { color: red; }
```

## Expect

- r/app/x.vue:2 -> node:lib
