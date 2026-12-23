---
id: swift-two-imports-no-such-member-silence
language: swift
category: trap
expectation: silence
cites: "the same"
---

## Rule

Neither of the two types has the member, so neither is chosen. It does not compile, on purpose.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Tokens"), .target(name: "Models"), .target(name: "App", dependencies: ["Tokens", "Models"])])
```

```swift path=Sources/Tokens/Tone.swift
public struct Tone { public init() {} }
```

```swift path=Sources/Models/Tone.swift
public struct Tone { public init() {} }
```

```swift path=Sources/App/Use.swift
import Tokens
import Models
func a() -> Any { Tone.other }
```

## Expect

- Sources/App/Use.swift:1 -> node:Tokens
- Sources/App/Use.swift:2 -> node:Models
- Sources/App/Use.swift:3 answers ambiguous Sources/Models/Tone.swift, Sources/Tokens/Tone.swift
- Sources/App/Use.swift:3 answers absent outside
