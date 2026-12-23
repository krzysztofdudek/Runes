---
id: swift-type-named-as-module-hides-module-edge
language: swift
category: trap
expectation: edge
cites: "tries 06, 53 of the note"
---

## Rule

`Net.Client` is the type nested in the own `enum Net`, not the one of the module `Net`.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Net"), .target(name: "App", dependencies: ["Net"])])
```

```swift path=Sources/Net/Client.swift
public struct Client {}
```

```swift path=Sources/App/a/Net.swift
enum Net { struct Client {} }
```

```swift path=Sources/App/b/Use.swift
import Net
let c: Net.Client? = nil
```

## Expect

- Sources/App/b/Use.swift:1 -> node:Net
- Sources/App/b/Use.swift:2 -> node:a
