---
id: scss-import-inside-css-file-silence
language: scss
category: trap
expectation: silence
cites: "trials N16d, M09"
---

## Rule

In a `.css` file every `@import` is plain CSS.

## Files

```css path=lib/x.css
@import "../oth/a";
```

```scss path=oth/a.scss
```

## Expect

- silence
