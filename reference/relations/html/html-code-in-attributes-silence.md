---
id: html-code-in-attributes-silence
language: html
category: trap
expectation: silence
cites: "HTML 3.2.6, 4.8.5"
---

## Rule

An `on…` attribute holds a script and `srcdoc` a whole page; neither is a use.

## Files

```html path=r/app/index.html
<b onclick="load('../b/a.js')">x</b>
<iframe srcdoc="<img src=../b/x.png>"></iframe>
```

```js path=r/b/a.js
export const a = 1;
```

```asset path=r/b/x.png
x
```

## Expect

- silence
