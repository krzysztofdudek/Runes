---
id: css-vue-commented-style-silence
language: css
category: trap
expectation: silence
cites: "stylesheet design, piece 10; languages/stylesheets.md, components"
---

## Rule

A `<style>` in an HTML comment or inside the `<template>` is no style of the component.

## Files

```vue path=r/a/Card.vue
<template>
  <style>@import "../b/x.css";</style>
</template>
<!--
<style>@import "../b/x.css";</style>
-->
```

```css path=r/b/x.css
p { color: red; }
```

## Expect

- silence
