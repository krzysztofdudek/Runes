---
id: html-inline-style-root-absolute-no-tool-silence
language: html
category: trap
expectation: silence
cites: "URL Standard 4.4"
---

## Rule

An address from `/` in a style of a page follows the rules of the page, not those of a stylesheet.

## Files

```json path=package.json
{}
```

```html path=index.html
<style>a { background: url(/x.png) }</style>
```

```asset path=x.png
x
```

## Expect

- silence
- index.html:1 answers absent unfollowed
