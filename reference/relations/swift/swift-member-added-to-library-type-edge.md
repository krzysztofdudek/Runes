---
id: swift-member-added-to-library-type-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Declarations, Extension Declaration; the note, 5.3"
---

## Rule

A member an extension adds to a type of a library leads to the file of the extension.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Ink.swift
import Foundation
extension Date { static let start = Date() }
```

```swift path=Sources/App/b/Use.swift
import Foundation
let c = Date.start
let d = Date.distantPast
```

## Expect

- Sources/App/b/Use.swift:2 -> node:a
