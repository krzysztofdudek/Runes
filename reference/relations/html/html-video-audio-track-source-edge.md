---
id: html-video-audio-track-source-edge
language: html
category: import
expectation: edge
cites: "HTML 4.8.2, 4.8.8-4.8.10"
---

## Rule

A video, its poster, a source, a track and an audio load their files.

## Files

```html path=r/app/index.html
<video src="../b/v.mp4" poster="../b/p.png"></video>
<video><source src="../b/w.mp4"></video>
<video><track src="../b/t.vtt"></video>
<audio src="../b/a.mp3"></audio>
```

```asset path=r/b/v.mp4
x
```

```asset path=r/b/p.png
x
```

```asset path=r/b/w.mp4
x
```

```asset path=r/b/t.vtt
x
```

```asset path=r/b/a.mp3
x
```

## Expect

- r/app/index.html:1 -> node:b
- r/app/index.html:2 -> node:b
- r/app/index.html:3 -> node:b
- r/app/index.html:4 -> node:b
