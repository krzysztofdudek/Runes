---
id: swift-top-level-after-error-silence
language: swift
category: trap
expectation: silence
cites: "the note, section 10, a damaged file"
---

## Rule

After an error a declaration may stand at another level than it seems, so it is only possible.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Broken.swift
class Session
  func f() {}
}
struct Request {}
```

```swift path=Sources/App/b/Use.swift
let r: Request? = nil
```

## Expect

- silence
- Sources/App/b/Use.swift:1 answers absent unfollowed
