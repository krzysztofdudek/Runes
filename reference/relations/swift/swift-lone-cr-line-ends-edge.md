---
id: swift-lone-cr-line-ends-edge
language: swift
category: trap
expectation: edge
cites: "The Swift Programming Language, LexicalStructure, line-break; try 16 of the note"
---

## Rule

A lone CR ends a line, so the use stands on the line an editor shows.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order {}
```

```swift path=Sources/App/b/Use.swift eol=cr
// uwaga
let a = 1
let o = Order()
```

## Expect

- Sources/App/b/Use.swift:3 -> node:a
