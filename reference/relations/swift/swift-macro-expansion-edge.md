---
id: swift-macro-expansion-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Expressions, Macro-Expansion Expression; try 32 of the note"
---

## Rule

A use of a macro of the repository leads to the file that declares it.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Kit")])
```

```swift path=Sources/Kit/a/Macros.swift
@freestanding(expression) macro stringify(_ v: Int) -> String = #externalMacro(module: "KitMacros", type: "StringifyMacro")
```

```swift path=Sources/Kit/b/Use.swift
let s = #stringify(1)
```

## Expect

- Sources/Kit/b/Use.swift:1 -> node:a
