import ExpoModulesCore

// iOS half of the workout notification: a Live Activity (lock screen and Dynamic Island) plus a
// local "rest over" notification. Same JS API as Android (modules/workout-notification/index.ts).
public class WorkoutNotificationModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WorkoutNotification")

    Events("onRestChanged", "onRestFinished")

    OnCreate {
      if #available(iOS 16.2, *) {
        WorkoutController.shared.emit = { [weak self] change in
          self?.sendEvent("onRestChanged", change)
        }
        WorkoutController.shared.endStale()
      }
    }

    Function("update") { (state: String) in
      if #available(iOS 16.2, *) { WorkoutController.shared.update(json: state) }
    }

    Function("stop") {
      if #available(iOS 16.2, *) { WorkoutController.shared.stop() }
    }

    // Nothing runs while iOS has the app suspended, so there is no foreground/background split.
    Function("setAppForeground") { (_: Bool) in }

    Function("getRestState") { () -> [String: Any]? in
      if #available(iOS 16.2, *) { return WorkoutController.shared.restState() }
      return nil
    }

    AsyncFunction("requestPermission") {
      if #available(iOS 16.2, *) { await WorkoutController.shared.requestPermission() }
    }
  }
}
