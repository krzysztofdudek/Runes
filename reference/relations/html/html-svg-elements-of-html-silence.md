---
id: html-svg-elements-of-html-silence
language: html
category: trap
expectation: silence
cites: "HTML 13.2.6.5"
---

## Rule

Inside `svg` and `math` a browser makes elements of that other language out of these names, and they load nothing.

## Files

```html path=r/app/index.html
<svg>
<video src="../b/v.mp4" poster="../b/x.png"></video>
<audio src="../b/v.mp4"></audio>
<source src="../b/v.mp4" srcset="../b/x.png"></source>
<track src="../b/v.mp4"></track>
<link rel="stylesheet" href="../b/s.css"></link>
<iframe src="../b/x.png"></iframe>
<object data="../b/x.png"></object>
<input type="image" src="../b/x.png"></input>
</svg>
<math>
<link rel="stylesheet" href="../b/s.css"></link>
<script src="../b/a.js"></script>
</math>
```

```asset path=r/b/v.mp4
x
```

```asset path=r/b/x.png
x
```

```css path=r/b/s.css
.x { color: red; }
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- silence
