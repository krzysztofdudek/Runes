---
id: swift-extension-of-library-type-nested-name-trap
language: swift
category: trap
expectation: edge
cites: "ASTScopeLookup.cpp; swift-docc, FastSymbolGraphJSONDecoderTests.swift"
---

## Rule

KNOWN LIMIT. In an extension of a library's type a bare name may be a type nested in it, so the repository's own type of that name is taken.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Names.swift
struct OutputFormatting {}
```

```swift path=Sources/App/b/Use.swift
import Foundation
extension JSONEncoder {
  func f(_ o: OutputFormatting) {}
}
```

## Expect

- Sources/App/b/Use.swift:3 -> node:a

## Why

Silence in every extension of a library's type would take away hundreds of right edges to avoid two wrong ones (measured over swift-docc).
