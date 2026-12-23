---
id: swift-property-wrapper-attribute-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Attributes, propertyWrapper; try 47 of the note"
---

## Rule

The attribute of a property wrapper is the name of its type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Kept.swift
@propertyWrapper struct Kept { var wrappedValue = 1 }
```

```swift path=Sources/App/b/View.swift
struct View1 { @Kept var a }
```

## Expect

- Sources/App/b/View.swift:1 -> node:a
