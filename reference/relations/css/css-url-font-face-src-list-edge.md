---
id: css-url-font-face-src-list-edge
language: css
category: usage-site
expectation: edge
cites: "CSS Fonts 4 §4.3"
---

## Rule

Each url() of a list of sources is an address; local() names no file.

## Files

```asset path=r/fonts/a.woff2
x
```

```asset path=r/fonts/a.woff
x
```

```css path=r/app/m.css
@font-face { font-family: A; src: local("A"),
 url(../fonts/a.woff2) format("woff2"),
 url(../fonts/a.woff) }
```

## Expect

r/app/m.css:2 -> node:fonts
r/app/m.css:3 -> node:fonts
