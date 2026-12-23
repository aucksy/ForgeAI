// swift-tools-version: 6.0
import PackageDescription

// R-1166: the messages, the counter, the outbox and the inbox of the Apple Watch link (plan apple-watch-foundation).
// This package exists for the tests, which run on Linux in apple-watch.yml. The iPhone app and the watch app compile
// the files of Sources/WatchLink directly, so nothing in them is `public` and no app file writes `import WatchLink`.
let package = Package(
  name: "WatchLink",
  platforms: [.iOS(.v18), .watchOS(.v11), .macOS(.v15)],
  products: [
    .library(name: "WatchLink", targets: ["WatchLink"])
  ],
  targets: [
    .target(name: "WatchLink", path: "Sources/WatchLink"),
    .testTarget(
      name: "WatchLinkTests",
      dependencies: ["WatchLink"],
      path: "Tests/WatchLinkTests",
      resources: [.copy("Fixtures")]
    ),
  ]
)
