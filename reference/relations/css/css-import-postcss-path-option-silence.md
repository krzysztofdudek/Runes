---
id: css-import-postcss-path-option-silence
language: css
category: trap
expectation: silence
cites: "postcss-import 17, the path option"
---

## Rule

Under a PostCSS configuration that gives postcss-import a path, a bare name may lead anywhere.

## Files

```js path=postcss.config.js
module.exports = { plugins: { 'postcss-import': { path: ['styles'] } } };
```

```css path=styles/theme/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "theme";
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed
