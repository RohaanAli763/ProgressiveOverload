import ActivityKit
import Foundation
import UserNotifications

private let minRestSec = 15
private let maxRestSec = 600
private let restNotificationId = "workout-rest-over"

// What JS sends (app/lib/workoutNotification.ts).
@available(iOS 16.2, *)
private struct IncomingState: Decodable {
  struct Rest: Decodable { let endAt: Double; let total: Int }
  struct Exercise: Decodable { let name: String; let done: Int; let total: Int }
  let title: String
  let startedAt: Double
  let exercises: [Exercise]
  let current: String?
  let doneSets: Int
  let totalSets: Int
  let rest: Rest?
  let restDuration: Int
  let palette: WorkoutAttributes.Palette?
}

// The Live Activity and the rest-over notification for the running workout. Called from the
// module (JS) and from the Live Activity buttons (AppIntents, in the background), so all state is
// behind a lock.
@available(iOS 16.2, *)
final class WorkoutController: @unchecked Sendable {
  static let shared = WorkoutController()

  /// Set by the module so button presses reach JS while the bridge is alive.
  var emit: (([String: Any]) -> Void)?

  private let lock = NSLock()
  private var state: IncomingState?
  private var activity: Activity<WorkoutAttributes>?

  // MARK: JS API

  func update(json: String) {
    guard let data = json.data(using: .utf8),
          let incoming = try? JSONDecoder().decode(IncomingState.self, from: data) else { return }
    lock.lock(); state = incoming; lock.unlock()
    push(incoming)
    scheduleRestNotification(incoming.rest)
  }

  func stop() {
    lock.lock(); state = nil; lock.unlock()
    cancelRestNotification()
    endAll()
  }

  func restState() -> [String: Any]? {
    lock.lock(); defer { lock.unlock() }
    guard let s = state else { return nil }
    return [
      "endAt": s.rest.map { $0.endAt as Any } ?? NSNull(),
      "total": s.rest?.total ?? 0,
      "restDuration": s.restDuration,
    ]
  }

  /// A leftover activity from a run iOS killed: there is no session now, so it must go.
  func endStale() {
    lock.lock(); let hasState = state != nil; lock.unlock()
    if !hasState { endAll() }
  }

  func requestPermission() async {
    _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
  }

  // MARK: Buttons

  /// Mirrors adjustRest() in app/lib/session.ts and the Android service.
  func adjustRest(by delta: Int) async {
    lock.lock()
    guard let s = state, let rest = s.rest else { lock.unlock(); return }
    let nowMs = Date().timeIntervalSince1970 * 1000
    if rest.endAt <= nowMs { lock.unlock(); return } // rest is over, nothing to adjust
    let next = IncomingState.Rest(
      endAt: max(nowMs + 1000, rest.endAt + Double(delta) * 1000),
      total: max(1, rest.total + delta)
    )
    let duration = min(maxRestSec, max(minRestSec, s.restDuration + delta))
    let updated = IncomingState(
      title: s.title, startedAt: s.startedAt, exercises: s.exercises, current: s.current,
      doneSets: s.doneSets, totalSets: s.totalSets, rest: next, restDuration: duration, palette: s.palette
    )
    state = updated
    lock.unlock()
    await pushAndWait(updated)
    scheduleRestNotification(next)
    emitRest(updated)
  }

  func skipRest() async {
    lock.lock()
    guard let s = state, s.rest != nil else { lock.unlock(); return }
    let updated = IncomingState(
      title: s.title, startedAt: s.startedAt, exercises: s.exercises, current: s.current,
      doneSets: s.doneSets, totalSets: s.totalSets, rest: nil, restDuration: s.restDuration, palette: s.palette
    )
    state = updated
    lock.unlock()
    await pushAndWait(updated)
    cancelRestNotification()
    emitRest(updated)
  }

  // MARK: Activity

  private func emitRest(_ s: IncomingState) {
    emit?([
      "endAt": s.rest.map { $0.endAt as Any } ?? NSNull(),
      "total": s.rest?.total ?? 0,
      "restDuration": s.restDuration,
    ])
  }

  private func content(for s: IncomingState) -> ActivityContent<WorkoutAttributes.ContentState> {
    // The exercise after the current one that still has sets to do.
    var next: String?
    if let current = s.current, let i = s.exercises.firstIndex(where: { $0.name == current }) {
      next = s.exercises[(i + 1)...].first(where: { $0.done < $0.total })?.name
    }
    let restEnd = s.rest.map { Date(timeIntervalSince1970: $0.endAt / 1000) }
    let state = WorkoutAttributes.ContentState(
      startedAt: Date(timeIntervalSince1970: s.startedAt / 1000),
      restEndAt: restEnd,
      restTotal: s.rest?.total ?? 0,
      current: s.current,
      next: next,
      doneSets: s.doneSets,
      totalSets: s.totalSets,
      palette: s.palette
    )
    // Stale after an hour without an update, so a forgotten workout does not sit there forever.
    return ActivityContent(state: state, staleDate: Date().addingTimeInterval(3600))
  }

  private func push(_ s: IncomingState) {
    Task { await pushAndWait(s) }
  }

  private func pushAndWait(_ s: IncomingState) async {
    guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
    let content = content(for: s)
    if let running = currentActivity() {
      await running.update(content)
      return
    }
    do {
      let created = try Activity.request(
        attributes: WorkoutAttributes(title: s.title), content: content, pushType: nil)
      lock.lock(); activity = created; lock.unlock()
    } catch {
      NSLog("[WorkoutNotification] Could not start the Live Activity: \(error)")
    }
  }

  private func currentActivity() -> Activity<WorkoutAttributes>? {
    lock.lock(); defer { lock.unlock() }
    if let activity, activity.activityState == .active { return activity }
    // After a JS reload the property is gone but the activity may still be running.
    activity = Activity<WorkoutAttributes>.activities.first(where: { $0.activityState == .active })
    return activity
  }

  private func endAll() {
    lock.lock(); activity = nil; lock.unlock()
    Task {
      for running in Activity<WorkoutAttributes>.activities {
        await running.end(nil, dismissalPolicy: .immediate)
      }
    }
  }

  // MARK: Rest-over notification
  // iOS suspends the app, so nothing could run when rest ends. A local notification fires anyway.
  // While the app is open nothing shows it (no foreground presentation handler) and RestTimer in
  // the app does the alert instead.

  private func scheduleRestNotification(_ rest: IncomingState.Rest?) {
    let center = UNUserNotificationCenter.current()
    center.removePendingNotificationRequests(withIdentifiers: [restNotificationId])
    guard let rest else { return }
    let seconds = rest.endAt / 1000 - Date().timeIntervalSince1970
    guard seconds > 1 else { return }
    let content = UNMutableNotificationContent()
    content.title = "Rest over"
    content.body = "Time for your next set"
    content.sound = .default
    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false)
    center.add(UNNotificationRequest(identifier: restNotificationId, content: content, trigger: trigger))
  }

  private func cancelRestNotification() {
    UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [restNotificationId])
  }
}
