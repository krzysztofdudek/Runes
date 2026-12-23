---
id: css-import-workspace-unexported-subpath-silence
language: css
category: trap
expectation: silence
cites: "Vite 8.4.5, webpack 5.114.2"
---

## Rule

A path that exports does not list is not followed, though the file is there.

## Files

```json path=packages/ui/package.json
{"name": "@acme/ui", "exports": {"./b.css": "./src/b.css"}}
```

```css path=packages/ui/src/b.css
.a { top: 0 }
```

```css path=packages/ui/hidden.css
.a { top: 0 }
```

```css path=packages/app/m.css
@import "@acme/ui/hidden.css";
```

## Expect

silence
packages/app/m.css:1 answers absent unfollowed
