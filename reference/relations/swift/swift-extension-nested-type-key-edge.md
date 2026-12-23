---
id: swift-extension-nested-type-key-edge
language: swift
category: nested
expectation: edge
cites: "tries 07, 30 of the note"
---

## Rule

A type nested in an extension lives in the file of the extension.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Outer.swift
enum Outer {}
```

```swift path=Sources/App/b/OuterInner.swift
extension Outer { struct Inner {} }
```

```swift path=Sources/App/c/Use.swift
let i: Outer.Inner? = nil
```

## Expect

- Sources/App/c/Use.swift:1 -> node:a
- Sources/App/c/Use.swift:1 -> node:b
- Sources/App/b/OuterInner.swift:1 -> node:a
