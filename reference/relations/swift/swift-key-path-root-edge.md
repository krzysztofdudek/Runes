---
id: swift-key-path-root-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Expressions, Key-Path Expression |"
---

## Rule

The root of a key path is a type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order { let id = 1 }
```

```swift path=Sources/App/b/Use.swift
let k = \Order.id
```

## Expect

- Sources/App/b/Use.swift:1 -> node:a
