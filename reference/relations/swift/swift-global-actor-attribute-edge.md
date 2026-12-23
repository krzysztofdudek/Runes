---
id: swift-global-actor-attribute-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Attributes, globalActor; try 47  of the note|"
---

## Rule

The attribute of a global actor is the name of its type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Disk.swift
@globalActor actor Disk { static let shared = Disk() }
```

```swift path=Sources/App/b/Use.swift
@Disk func save() {}
```

## Expect

- Sources/App/b/Use.swift:1 -> node:a
