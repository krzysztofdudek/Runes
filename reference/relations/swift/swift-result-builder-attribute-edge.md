---
id: swift-result-builder-attribute-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Attributes, resultBuilder; try 47  of the note|"
---

## Rule

The attribute of a result builder is the name of its type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Rows.swift
@resultBuilder enum Rows { static func buildBlock(_ x: Int...) -> [Int] { x } }
```

```swift path=Sources/App/b/Use.swift
@Rows func rows() -> [Int] { 1; 2 }
```

## Expect

- Sources/App/b/Use.swift:1 -> node:a
