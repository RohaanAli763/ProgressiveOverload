import AppIntents

// The buttons on the Live Activity (iOS 17+). The widget extension has same-named copies
// (targets/workout-activity/RestIntents.swift) that only describe the button; iOS runs perform()
// here, in the app's process, even while the app is in the background.
@available(iOS 17.0, *)
struct AdjustRestIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Adjust rest"

  @Parameter(title: "Seconds")
  var delta: Int

  init() {}
  init(delta: Int) { self.delta = delta }

  func perform() async throws -> some IntentResult {
    if #available(iOS 16.2, *) {
      await WorkoutController.shared.adjustRest(by: delta)
    }
    return .result()
  }
}

@available(iOS 17.0, *)
struct SkipRestIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Skip rest"

  init() {}

  func perform() async throws -> some IntentResult {
    if #available(iOS 16.2, *) {
      await WorkoutController.shared.skipRest()
    }
    return .result()
  }
}
