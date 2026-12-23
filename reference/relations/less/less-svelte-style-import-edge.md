---
id: less-svelte-style-import-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, Less in other files"
---

## Rule

The same in a Svelte component.

## Files

```svelte path=r/app/x.svelte
<p>x</p>
<style lang="less">
  @import "../lib/a";
</style>
```

```less path=r/lib/a.less
.x { color: red; }
```

## Expect

- r/app/x.svelte:3 -> node:lib
