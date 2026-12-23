---
id: css-svelte-style-import-edge
language: css
category: import
expectation: edge
cites: "stylesheet design, piece 10; languages/stylesheets.md, components"
---

## Rule

The same in a Svelte component.

## Files

```svelte path=r/a/Card.svelte
<p>x</p>
<style>
  @import "../b/x.css";
</style>
```

```css path=r/b/x.css
p { color: red; }
```

## Expect

- r/a/Card.svelte:3 -> node:b
