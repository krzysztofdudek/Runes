---
id: css-url-property-initial-value-silence
language: css
category: trap
expectation: silence
cites: "Chrome 156, Vite 8.4.5, webpack 5.114.2"
---

## Rule

A relative address in the initial-value of @property is counted from the page by Chrome and from the sheet by a bundler.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
@property --p { syntax: "<url>"; inherits: false; initial-value: url(../img/a.png) }
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed
