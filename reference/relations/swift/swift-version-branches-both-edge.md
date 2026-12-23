---
id: swift-version-branches-both-edge
language: swift
category: usage-site
expectation: edge
cites: "SE-0308; try 61 of the note"
---

## Rule

Both branches of `#if swift(…)` count, whichever this grammar would take.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Kinds.swift
struct New {}
struct Old {}
```

```swift path=Sources/App/b/Use.swift
#if swift(>=6.0)
let a: New? = nil
#else
let a: Old? = nil
#endif
```

## Expect

- Sources/App/b/Use.swift:2 -> node:a
- Sources/App/b/Use.swift:4 -> node:a
