---
id: css-url-value-name-silence
language: css
category: trap
expectation: silence
cites: "postcss-modules-values, css-loader, Vite"
---

## Rule

The tools put the value of a name of @value into url() and @import too, so the written address is not the one they read.

## Files

```css path=app/m.css
@value a: red;
@import url(./a.css);
.b { c: url(./a.png); }
```

```asset path=app/a.png
x
```

```asset path=app/red.png
x
```

```css path=app/a.css
```

```css path=app/red.css
```

## Expect

- silence
