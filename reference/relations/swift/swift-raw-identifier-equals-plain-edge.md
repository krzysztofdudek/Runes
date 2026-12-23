---
id: swift-raw-identifier-equals-plain-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, LexicalStructure, Identifiers; try 13 of the note"
---

## Rule

Backticks are not part of a name: `` `Order` `` is `Order`.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct `Order` {}
struct `Two Words` {}
```

```swift path=Sources/App/b/Use.swift
let a = Order()
let b = `Two Words`()
```

## Expect

- Sources/App/b/Use.swift:1 -> node:a
- Sources/App/b/Use.swift:2 -> node:a
