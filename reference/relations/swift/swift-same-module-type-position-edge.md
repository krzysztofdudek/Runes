---
id: swift-same-module-type-position-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Declarations, Top-Level Code; try 01 of the note"
---

## Rule

A type declared at the top of another file of the same module is seen without an import.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order {}
```

```swift path=Sources/App/b/Refund.swift
struct Refund { let order: Order }
```

## Expect

- Sources/App/b/Refund.swift:1 -> node:a
