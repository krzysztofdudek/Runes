---
id: swift-external-supertype-member-trap
language: swift
category: trap
expectation: edge
cites: "ASTScopeLookup.cpp; try 31 of the note"
---

## Rule

KNOWN LIMIT. A type nested in a superclass of a library is not known, so the repository's own type of that name is taken.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/OutputFormatting.swift
struct OutputFormatting {}
```

```swift path=Sources/App/b/Panel.swift
import Foundation
class Panel: JSONEncoder, @unchecked Sendable {
  var s: OutputFormatting?
}
```

## Expect

- Sources/App/b/Panel.swift:3 -> node:a

## Why

Silencing every name in a type with a supertype from outside would drop most edges of the module. The edge is false only when the library's superclass declares a nested type of the same name, which Runes cannot see.
