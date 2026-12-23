---
id: less-vue-style-url-edge
language: less
category: usage-site
expectation: edge
cites: "docs/languages/less.md, Less in other files"
---

## Rule

An address in a Less style counts from the component.

## Files

```vue path=r/app/x.vue
<style lang="less">
.x { background: url(../img/a.png); }
</style>
```

```asset path=r/img/a.png
x
```

## Expect

- r/app/x.vue:2 -> node:img
