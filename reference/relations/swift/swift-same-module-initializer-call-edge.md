---
id: swift-same-module-initializer-call-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Expressions, Function Call Expression; try 01 of the note"
---

## Rule

A capitalised name called in an expression is the type, so making a value depends on the file that declares it.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order {}
```

```swift path=Sources/App/b/Make.swift
func make() { _ = Order() }
```

## Expect

- Sources/App/b/Make.swift:1 -> node:a
