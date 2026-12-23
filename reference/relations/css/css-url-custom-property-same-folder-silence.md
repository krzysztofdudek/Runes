---
id: css-url-custom-property-same-folder-silence
language: css
category: usage-site
expectation: silence
cites: "probe 5"
---

## Rule

A relative address in a custom property is read where var() stands by a browser and where it is set by a bundler.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
:root { --i: url(../img/a.png) }
.a { background: var(--i) }
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed
