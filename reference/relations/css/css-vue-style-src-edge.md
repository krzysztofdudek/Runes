---
id: css-vue-style-src-edge
language: css
category: import
expectation: edge
cites: "stylesheet design, piece 10; languages/stylesheets.md, components"
---

## Rule

A `<style src>` with nothing inside names its stylesheet, at the line of its tag.

## Files

```vue path=r/a/Card.vue
<template><p>x</p></template>
<style src="../b/x.css"></style>
```

```css path=r/b/x.css
p { color: red; }
```

## Expect

- r/a/Card.vue:2 -> node:b
