---
id: html-vite-alias-pattern-takes-what-it-holds-edge
language: html
category: import
expectation: edge
cites: "Vite 8"
---

## Rule

An alias whose key is a pattern without `^` takes the addresses that hold the plain characters it begins with, and no others.

## Files

```javascript path=vite.config.js
export default { resolve: { alias: [{ find: /~@ibm\/plex\/(.*)/, replacement: "/fonts/$1" }] } };
```

```html path=index.html
<script type="module" src="~@ibm/plex/a.js"></script>
<script type="module" src="/src/main.js"></script>
```

```javascript path=~@ibm/plex/a.js owner=b
export const a = 1;
```

```javascript path=src/main.js owner=c
export const a = 1;
```

```javascript path=package.json
{"devDependencies":{"vite":"8"}}
```

## Expect

- index.html:2 -> node:c

## Why

The alias of a font package says nothing about the entry script of the page. Taken for a key that matches anything, it silenced every address.
