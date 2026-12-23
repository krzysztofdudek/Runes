---
id: swift-macro-of-imported-module-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Expressions, Macro-Expansion Expression"
---

## Rule

A public macro of an imported module leads to the file that declares it.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Kit"), .target(name: "App", dependencies: ["Kit"])])
```

```swift path=Sources/Kit/Macros.swift
@freestanding(expression) public macro stringify(_ v: Int) -> String = #externalMacro(module: "KitMacros", type: "StringifyMacro")
```

```swift path=Sources/App/Use.swift
import Kit
let s = #stringify(1)
```

## Expect

- Sources/App/Use.swift:1 -> node:Kit
- Sources/App/Use.swift:2 -> node:Kit
