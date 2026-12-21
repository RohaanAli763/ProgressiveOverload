import ActivityKit
import Foundation

// KEEP IN SYNC with modules/workout-notification/ios/WorkoutAttributes.swift: the app and the widget
// extension each compile their own copy, and ActivityKit matches them by name and shape.
@available(iOS 16.2, *)
struct WorkoutAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var startedAt: Date
    var restEndAt: Date?
    var restTotal: Int
    var current: String?
    var next: String?
    var doneSets: Int
    var totalSets: Int
  }

  var title: String
}
