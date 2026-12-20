package expo.modules.workoutnotification

import java.lang.ref.WeakReference

// Shared between the JS module and the service (they live in the same process).
object WorkoutBridge {
  @Volatile var appInForeground: Boolean = true
  @Volatile var module: WeakReference<WorkoutNotificationModule>? = null

  fun emit(name: String, body: Map<String, Any?>) {
    module?.get()?.sendEvent(name, body)
  }
}
