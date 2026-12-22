---
id: typescript-new-url-exact-file-edge
language: typescript
category: dynamic
expectation: edge
cites: "WHATWG URL Standard (relative reference against a file: base); Node `url.fileURLToPath`"
---

## Rule

The address of `new URL('<literal>', import.meta.url)` is read as a URL reads it from the file that writes it: a query and a fragment do not count, `%20` is a space.

## Files

```ts path=r/b/a b.js

```

```js path=r/c/worker.js

```

```json path=package.json
{ "name": "app", "dependencies": { "pkg": "1" } }
```

```ts path=r/app/use.ts
new URL('../b/a%20b.js', import.meta.url);
new Worker(new URL('../c/worker.js?v=1#x', import.meta.url), { type: 'module' });
```

## Expect

- r/app/use.ts:1 -> node:b
- r/app/use.ts:2 -> node:c

## Why

The address names exactly one file, and a worker built from it loads that file.
