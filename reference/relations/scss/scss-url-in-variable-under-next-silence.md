---
id: scss-url-in-variable-under-next-silence
language: scss
category: trap
expectation: silence
cites: "Next.js 16, webpack and Turbopack"
---

## Rule

Next.js goes by the source map of Sass, which gives a variable the place of its use in a list.

## Files

```js path=next.config.mjs
export default {};
```

```scss path=app/m.scss
@use "../lib/a";
.u { b: a.$x no-repeat; }
```

```scss path=lib/_a.scss
$x: url(i.png);
```

```asset path=lib/i.png
x
```

```asset path=app/i.png
x
```

## Expect

- app/m.scss:1 -> node:lib
- lib/_a.scss:1 answers absent unfollowed
