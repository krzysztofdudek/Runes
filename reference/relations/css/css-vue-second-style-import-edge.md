---
id: css-vue-second-style-import-edge
language: css
category: import
expectation: edge
cites: "stylesheet design, piece 10; languages/stylesheets.md, components"
---

## Rule

Each `<style>` is a sheet of its own, so an `@import` of the second does not stand after the rules of the first.

## Files

```vue path=r/a/Card.vue
<style>
p { color: red; }
</style>
<style scoped>
@import "../b/x.css";
</style>
```

```css path=r/b/x.css
p { color: red; }
```

## Expect

- r/a/Card.vue:5 -> node:b
