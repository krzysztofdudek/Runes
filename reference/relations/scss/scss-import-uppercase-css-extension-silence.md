---
id: scss-import-uppercase-css-extension-silence
language: scss
category: trap
expectation: silence
cites: "trial L09m"
---

## Rule

`.CSS` is no `.css`, and no ending Sass knows.

## Files

```scss path=app/m.scss
@import "../lib/a.CSS";
```

```scss path=lib/a.scss
```

```css path=lib/a.css
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence
