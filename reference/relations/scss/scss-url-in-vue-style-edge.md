---
id: scss-url-in-vue-style-edge
language: scss
category: import
expectation: edge
cites: "Vite 8 with @vitejs/plugin-vue"
---

## Rule

A style of a component is never a partial, so its url() counts from the component.

## Files

```vue path=app/_M.vue
<style lang="scss">
.a { b: url(../img/i.png); }
</style>
```

```asset path=img/i.png
x
```

## Expect

- app/_M.vue:2 -> node:img
