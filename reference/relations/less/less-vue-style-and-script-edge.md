---
id: less-vue-style-and-script-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, Less in other files"
---

## Rule

A component has a script view and a Less view, each on its own lines.

## Files

```vue path=r/app/x.vue
<script setup lang="ts">
import { b } from '../js/b';
</script>
<style lang="less" scoped>
@import "../lib/a";
</style>
```

```typescript path=r/js/b.ts
export const b = 1;
```

```less path=r/lib/a.less
.x { color: red; }
```

## Expect

- r/app/x.vue:2 -> node:js
- r/app/x.vue:5 -> node:lib
