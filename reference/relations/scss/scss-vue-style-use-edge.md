---
id: scss-vue-style-use-edge
language: scss
category: import
expectation: edge
cites: "stylesheet design, piece 10; languages/stylesheets.md, components"
---

## Rule

`<style lang="scss">` loads as a `.scss` file does.

## Files

```vue path=r/a/Card.vue
<style lang="scss" scoped>
@use "../b/x";
</style>
```

```scss path=r/b/_x.scss
$a: 1;
```

## Expect

- r/a/Card.vue:2 -> node:b
