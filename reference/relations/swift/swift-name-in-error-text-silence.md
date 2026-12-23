---
id: swift-name-in-error-text-silence
language: swift
category: trap
expectation: silence
cites: "the rule of Runes (kotlin-unrecoverable-decl-fails-closed)"
---

## Rule

The own module may declare the name in text the grammar could not read, so the import is not taken.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/Order.swift
public struct Order {}
```

```swift path=Sources/App/a/Broken.swift
let = ( struct Order { ]
```

```swift path=Sources/App/b/Use.swift
import Core
func f(_ o: Order) {}
```

## Expect

- Sources/App/b/Use.swift:1 -> node:Core
- Sources/App/b/Use.swift:2 answers absent unfollowed
