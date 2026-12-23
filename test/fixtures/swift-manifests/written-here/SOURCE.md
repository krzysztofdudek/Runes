# Source

Written for this repository, under its own licence. Four packages of a made-up tea shop, side by side, in the forms an application split into local packages uses:

- `.package(name:path:)`, several in one list, beside `.package(url:)` with `from:`, `exact:` and `branch:`;
- one target and at most one test, neither with a `path:`, the last element of a list with a comma and without;
- `dependencies:` of a target with `.product(name:package:)` and with plain names, the target's own among them;
- `.library` products that name a target like the package;
- `swiftSettings:` with calls that hold a type (`MainActor.self`).

They are data for `test/relations/extractors/swift-manifest.test.mjs` and are not part of the package.
