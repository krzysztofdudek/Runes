---
id: css-vue-style-less-silence
language: css
category: trap
expectation: silence
cites: "stylesheet design, piece 10; languages/stylesheets.md, components"
---

## Rule

A `<style>` of another language has no view.

## Files

```vue path=r/a/Card.vue
<style lang="less">
@import "../b/x.css";
</style>
```

```css path=r/b/x.css
p { color: red; }
```

## Expect

- silence
