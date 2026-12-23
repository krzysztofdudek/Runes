---
id: swift-attached-macro-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Attributes, attached; try 32 of the note"
---

## Rule

An attribute that is no type is a macro.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Kit")])
```

```swift path=Sources/Kit/a/Macros.swift
@attached(member) macro AddInit() = #externalMacro(module: "KitMacros", type: "AddInitMacro")
```

```swift path=Sources/Kit/b/Use.swift
@AddInit struct S {}
```

## Expect

- Sources/Kit/b/Use.swift:1 -> node:a
