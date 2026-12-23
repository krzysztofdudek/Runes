---
id: css-url-overridden-declaration-edge
language: css
category: trap
expectation: edge
cites: "CSS Fonts 4 §4.3"
---

## Rule

A declaration that a later one overrides still names its file.

## Files

```asset path=r/fonts/a.eot
x
```

```asset path=r/fonts/a.woff2
x
```

```css path=r/app/m.css
@font-face {
 src: url(../fonts/a.eot);
 src: url(../fonts/a.woff2);
}
```

## Expect

r/app/m.css:2 -> node:fonts
r/app/m.css:3 -> node:fonts
