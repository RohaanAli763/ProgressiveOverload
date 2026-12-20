package expo.modules.workoutnotification

import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

class WorkoutNotificationModule : Module() {
  private val context: Context?
    get() = appContext.reactContext?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("WorkoutNotification")

    Events("onRestChanged", "onRestFinished")

    OnCreate {
      WorkoutBridge.module = WeakReference(this@WorkoutNotificationModule)
    }

    OnDestroy {
      if (WorkoutBridge.module?.get() === this@WorkoutNotificationModule) WorkoutBridge.module = null
    }

    // `state` is a JSON string of WorkoutState. The first call starts the service.
    Function("update") { state: String ->
      val running = WorkoutService.instance
      if (running != null) {
        running.postState(state)
      } else {
        context?.let { ctx ->
          try {
            val intent = Intent(ctx, WorkoutService::class.java)
              .setAction(WorkoutService.ACTION_UPDATE)
              .putExtra(WorkoutService.EXTRA_STATE, state)
            ContextCompat.startForegroundService(ctx, intent)
          } catch (e: Exception) {
            // e.g. the app is in the background where Android does not allow starting it.
            Log.w("WorkoutNotification", "Could not start the workout service", e)
          }
        }
      }
    }

    Function("stop") {
      context?.let { it.stopService(Intent(it, WorkoutService::class.java)) }
    }

    Function("setAppForeground") { foreground: Boolean ->
      WorkoutBridge.appInForeground = foreground
      WorkoutService.instance?.onForegroundChanged(foreground)
    }

    // null when no workout notification is running.
    Function("getRestState") {
      WorkoutService.instance?.restState()
    }
  }
}
