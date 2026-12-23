---
id: swift-extension-of-type-from-extension-edge
language: swift
category: nested
expectation: edge
cites: "try 58 of the note"
---

## Rule

An extended type that stands in an extension of another file is found in every order of the files.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/V2.swift
extension API.V2 { func f(_ r: Req) {} }
```

```swift path=Sources/App/b/Outer.swift
extension API { enum V2 { struct Req {} } }
```

```swift path=Sources/App/c/API.swift
enum API {}
```

```swift path=Sources/App/d/Req.swift
struct Req {}
```

## Expect

- Sources/App/a/V2.swift:1 -> node:c
- Sources/App/a/V2.swift:1 -> node:b
- Sources/App/b/Outer.swift:1 -> node:c
