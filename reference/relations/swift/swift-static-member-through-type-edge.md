---
id: swift-static-member-through-type-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Expressions, Explicit Member Expression"
---

## Rule

`Color.red`, `Color.shared` and `Color.self` begin with the type, so each leads to its file.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Color.swift
enum Color { case red; static let shared = Color.red }
```

```swift path=Sources/App/b/Use.swift
let a = Color.red
let b = Color.shared
let c = Color.self
```

## Expect

- Sources/App/b/Use.swift:1 -> node:a
- Sources/App/b/Use.swift:2 -> node:a
- Sources/App/b/Use.swift:3 -> node:a
