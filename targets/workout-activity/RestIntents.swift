import AppIntents

// Only describes the buttons. The real perform() is in the app
// (modules/workout-notification/ios/RestIntents.swift); iOS runs it there. Names must match.
@available(iOS 17.0, *)
struct AdjustRestIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Adjust rest"

  @Parameter(title: "Seconds")
  var delta: Int

  init() {}
  init(delta: Int) { self.delta = delta }

  func perform() async throws -> some IntentResult { .result() }
}

@available(iOS 17.0, *)
struct SkipRestIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Skip rest"

  init() {}

  func perform() async throws -> some IntentResult { .result() }
}
