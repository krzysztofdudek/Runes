---
id: scss-vue-style-and-script-edge
language: scss
category: import
expectation: edge
cites: "stylesheet design, piece 10; languages/stylesheets.md, components"
---

## Rule

The script and the styles of one component give their uses, each in its own language.

## Files

```vue path=r/a/Card.vue
<script setup lang="ts">
import { y } from "../c/y";
</script>
<style lang="scss">
@use "../b/x";
</style>
```

```scss path=r/b/_x.scss
$a: 1;
```

```ts path=r/c/y.ts
export const y = 1;
```

## Expect

- r/a/Card.vue:2 -> node:c
- r/a/Card.vue:5 -> node:b
