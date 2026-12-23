// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "Teapot",
    defaultLocalization: "pl",
    products: [.library(name: "Teapot", targets: ["Teapot"])],
    dependencies: [
        .package(name: "Kettle", path: "../Kettle"),
        .package(url: "https://example.com/porcelain", exact: "0.9.2")
    ],
    targets: [
        .target(
            name: "Teapot",
            dependencies: [
                .product(name: "Kettle", package: "Kettle"),
                .product(name: "Glaze", package: "porcelain")
            ],
            swiftSettings: [.defaultIsolation(MainActor.self), .swiftLanguageMode(.v6)]
        )
    ]
)
