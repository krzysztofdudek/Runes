---
id: css-vue-style-import-edge
language: css
category: import
expectation: edge
cites: "stylesheet design, piece 10; languages/stylesheets.md, components"
---

## Rule

An `@import` in a `<style>` of a Vue component is read from the folder of the component, at its line in the component.

## Files

```vue path=r/a/Card.vue
<template>
  <p>x</p>
</template>
<style scoped>
@import "../b/x.css";
</style>
```

```css path=r/b/x.css
p { color: red; }
```

## Expect

- r/a/Card.vue:5 -> node:b
