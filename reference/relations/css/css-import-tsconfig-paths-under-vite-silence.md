---
id: css-import-tsconfig-paths-under-vite-silence
language: css
category: trap
expectation: silence
cites: "Vite 8.4.5 applies no tsconfig paths to a stylesheet"
---

## Rule

Under a Vite configuration the paths of a tsconfig do not apply.

## Files

```json path=tsconfig.json
{"compilerOptions": {"paths": {"@app/*": ["./src/*"]}}}
```

```ts path=vite.config.ts
export default {};
```

```css path=src/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "@app/base/a.css";
```

## Expect

silence
r/app/m.css:1 answers absent outside
