---
id: swift-two-imports-chosen-by-member-edge
language: swift
category: trap
expectation: edge
cites: "a trial over a Swift application"
---

## Rule

In an expression the compiler tries both types and keeps the one that has the member.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Tokens"), .target(name: "Models"), .target(name: "App", dependencies: ["Tokens", "Models"])])
```

```swift path=Sources/Tokens/Tone.swift
public enum Tone { case gold }
```

```swift path=Sources/Models/Tone.swift
public struct Tone { public static let bell = 1 }
```

```swift path=Sources/App/Use.swift
import Tokens
import Models
func a() -> Any { Tone.gold }
func b() -> Any { Tone.bell }
```

## Expect

- Sources/App/Use.swift:1 -> node:Tokens
- Sources/App/Use.swift:2 -> node:Models
- Sources/App/Use.swift:3 -> node:Tokens
- Sources/App/Use.swift:4 -> node:Models
