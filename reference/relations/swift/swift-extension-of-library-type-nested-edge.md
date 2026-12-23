---
id: swift-extension-of-library-type-nested-edge
language: swift
category: nested
expectation: edge
cites: "try 30 of the note"
---

## Rule

A type the repository adds to a type of a library belongs to the repository.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Page.swift
extension Array { struct Page {} }
```

```swift path=Sources/App/b/Use.swift
let p: Array<Int>.Page? = nil
```

## Expect

- Sources/App/b/Use.swift:1 -> node:a
