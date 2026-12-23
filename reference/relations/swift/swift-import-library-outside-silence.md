---
id: swift-import-library-outside-silence
language: swift
category: builtin
expectation: silence
cites: "The Swift Programming Language, Declarations, Import Declaration"
---

## Rule

A module outside the repository gives no edge, nor do its names.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/Use.swift
import Foundation
let d: Date? = nil
```

## Expect

- silence
- Sources/App/Use.swift:1 answers absent outside
- Sources/App/Use.swift:2 answers absent outside
