---
id: swift-macro-declaration-names-implementation-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Declarations, Macro Declaration; try 32 of the note"
---

## Rule

`#externalMacro` names the module and the type of the implementation in strings.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
import CompilerPluginSupport
let package = Package(name: "p", targets: [.macro(name: "KitMacros"), .target(name: "Kit", dependencies: ["KitMacros"])])
```

```swift path=Sources/KitMacros/Stringify.swift
struct StringifyMacro {}
```

```swift path=Sources/Kit/Macros.swift
@freestanding(expression) macro stringify(_ v: Int) -> String = #externalMacro(module: "KitMacros", type: "StringifyMacro")
```

## Expect

- Sources/Kit/Macros.swift:1 -> node:KitMacros
