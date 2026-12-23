---
id: swift-key-path-without-root-silence
language: swift
category: dynamic
expectation: silence
cites: "The Swift Programming Language, Expressions, Key-Path Expression"
---

## Rule

A key path without a root takes its type from the context.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order { let id = 1 }
func orders() -> [Order] { [] }
```

```swift path=Sources/App/b/Use.swift
func f(_ k: Int = orders().map(\.id).count) {}
```

## Expect

- silence
