package expo.modules.workoutnotification

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

// Keeps the workout notification alive while the app is in the background. The elapsed and rest
// clocks are Chronometer views, so they tick without any code running; this service only reposts
// the notification when the workout changes and handles the -15 / +15 / Skip buttons itself, so
// they work even if the JS side is paused.
class WorkoutService : Service() {
  private var state: WorkoutState? = null
  private val handler = Handler(Looper.getMainLooper())
  private var restEndRunnable: Runnable? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var alertedEndAt: Long = -1

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    instance = this
    createChannels()
    // Must become a foreground service right away (Android kills the app otherwise); the real
    // content follows as soon as the state arrives.
    startInForeground(buildOngoing())
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_UPDATE -> intent.getStringExtra(EXTRA_STATE)?.let { WorkoutState.parse(it) }?.let { apply(it) }
      ACTION_REST_MINUS -> adjust(-REST_ADJUST_SEC)
      ACTION_REST_PLUS -> adjust(REST_ADJUST_SEC)
      ACTION_SKIP -> skipRest()
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    cancelRestTimer()
    handler.removeCallbacksAndMessages(null)
    notificationManager().cancel(ALERT_ID)
    if (instance === this) instance = null
    super.onDestroy()
  }

  // Called from the JS thread.
  fun postState(json: String) {
    val parsed = WorkoutState.parse(json) ?: return
    handler.post { apply(parsed) }
  }

  fun onForegroundChanged(foreground: Boolean) {
    // Back in the app: the rest-over alert is no longer needed.
    if (foreground) handler.post { notificationManager().cancel(ALERT_ID) }
  }

  fun restState(): Map<String, Any?> {
    val s = state
    return mapOf(
      "endAt" to s?.rest?.endAt?.toDouble(),
      "total" to s?.rest?.total,
      "restDuration" to s?.restDuration
    )
  }

  private fun apply(newState: WorkoutState) {
    state = newState
    scheduleRestEnd()
    post()
  }

  // Same rules as adjustRest in app/lib/session.ts.
  private fun adjust(deltaSec: Int) {
    val s = state ?: return
    val rest = s.rest ?: return
    val now = System.currentTimeMillis()
    if (rest.endAt <= now) return // rest is over, nothing to adjust
    val next = RestInfo(
      endAt = maxOf(now + 1000, rest.endAt + deltaSec * 1000L),
      total = maxOf(1, rest.total + deltaSec)
    )
    val duration = minOf(MAX_REST_SEC, maxOf(MIN_REST_SEC, s.restDuration + deltaSec))
    state = s.copy(rest = next, restDuration = duration)
    scheduleRestEnd()
    post()
    WorkoutBridge.emit(
      "onRestChanged",
      mapOf("endAt" to next.endAt.toDouble(), "total" to next.total, "restDuration" to duration)
    )
  }

  private fun skipRest() {
    val s = state ?: return
    if (s.rest == null) return
    state = s.copy(rest = null)
    cancelRestTimer()
    notificationManager().cancel(ALERT_ID)
    post()
    WorkoutBridge.emit(
      "onRestChanged",
      mapOf("endAt" to null, "total" to 0, "restDuration" to s.restDuration)
    )
  }

  private fun scheduleRestEnd() {
    cancelRestTimer()
    val rest = state?.rest ?: return
    val delay = rest.endAt - System.currentTimeMillis()
    if (delay <= 0) return
    // Keep the CPU awake until the rest ends, so the timer can't be delayed while the screen is off.
    val power = getSystemService(Context.POWER_SERVICE) as PowerManager
    wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "gymyaki:rest").apply {
      setReferenceCounted(false)
      acquire(delay + 10_000)
    }
    val run = Runnable { onRestEnded(rest.endAt) }
    restEndRunnable = run
    handler.postDelayed(run, delay)
  }

  private fun cancelRestTimer() {
    restEndRunnable?.let { handler.removeCallbacks(it) }
    restEndRunnable = null
    wakeLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
  }

  private fun onRestEnded(endAt: Long) {
    restEndRunnable = null
    wakeLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
    post() // switches to "Rest over"
    // In the app, JS already gives the haptic and the spoken cue.
    if (!WorkoutBridge.appInForeground && alertedEndAt != endAt) {
      alertedEndAt = endAt
      notificationManager().notify(ALERT_ID, buildAlert())
    }
    WorkoutBridge.emit("onRestFinished", mapOf("endAt" to endAt.toDouble()))
  }

  private fun post() {
    notificationManager().notify(NOTIFICATION_ID, buildOngoing())
  }

  private fun startInForeground(notification: Notification) {
    val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
    ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
  }

  private fun notificationManager() = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  private fun createChannels() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = notificationManager()
    manager.createNotificationChannel(
      NotificationChannel(CHANNEL_ONGOING, "Workout in progress", NotificationManager.IMPORTANCE_LOW).apply {
        description = "Shows the running workout, its time and the rest timer"
        setShowBadge(false)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
    )
    manager.createNotificationChannel(
      NotificationChannel(CHANNEL_REST_OVER, "Rest over", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "Buzzes when your rest between sets is over"
        enableVibration(true)
        vibrationPattern = longArrayOf(0, 250, 150, 250)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
    )
  }

  private fun launchIntent(): PendingIntent? {
    val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return null
    launch.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(this, 0, launch, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  private fun actionIntent(action: String, requestCode: Int): PendingIntent {
    val intent = Intent(this, WorkoutService::class.java).setAction(action)
    return PendingIntent.getService(this, requestCode, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  private fun buildOngoing(): Notification {
    val builder = NotificationCompat.Builder(this, CHANNEL_ONGOING)
      .setSmallIcon(R.drawable.ic_stat_workout)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setCategory("workout")
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .setContentIntent(launchIntent())

    val s = state ?: return builder.setContentTitle("Workout").build()

    val resting = s.rest != null && s.rest.endAt > System.currentTimeMillis()
    builder
      .setContentTitle(s.title)
      .setContentText(subtitle(s))
      .setStyle(NotificationCompat.DecoratedCustomViewStyle())
      .setCustomContentView(views(R.layout.notification_workout_small, s, false))
      .setCustomBigContentView(views(R.layout.notification_workout_big, s, true))
    if (resting) {
      builder
        .addAction(0, "−${REST_ADJUST_SEC}s", actionIntent(ACTION_REST_MINUS, 1))
        .addAction(0, "+${REST_ADJUST_SEC}s", actionIntent(ACTION_REST_PLUS, 2))
        .addAction(0, "Skip", actionIntent(ACTION_SKIP, 3))
    }
    return builder.build()
  }

  private fun subtitle(s: WorkoutState): String {
    val sets = "${s.doneSets}/${s.totalSets} sets"
    return if (s.current != null) "${s.current} · $sets" else "All sets done · $sets"
  }

  // Chronometer bases are in SystemClock.elapsedRealtime() time, so wall-clock moments are converted.
  private fun views(layout: Int, s: WorkoutState, big: Boolean): RemoteViews {
    val views = RemoteViews(packageName, layout)
    val now = System.currentTimeMillis()
    val elapsedNow = SystemClock.elapsedRealtime()
    views.setTextViewText(R.id.title, s.title)
    views.setChronometer(R.id.elapsed, elapsedNow - (now - s.startedAt), null, true)
    views.setTextViewText(R.id.subtitle, subtitle(s))
    s.palette?.let { palette ->
      views.setInt(R.id.workout_content, "setBackgroundColor", palette.surface)
      views.setTextColor(R.id.title, palette.text)
      views.setTextColor(R.id.elapsed, palette.text)
      views.setTextColor(R.id.subtitle, palette.muted)
      views.setTextColor(R.id.rest_label, palette.accent)
      views.setTextColor(R.id.rest_timer, palette.accent)
      if (big) views.setTextColor(R.id.exercise_list, palette.muted)
    }

    val rest = s.rest
    if (rest == null) {
      views.setViewVisibility(R.id.rest_row, android.view.View.GONE)
    } else {
      views.setViewVisibility(R.id.rest_row, android.view.View.VISIBLE)
      if (rest.endAt > now) {
        views.setTextViewText(R.id.rest_label, "Rest")
        views.setViewVisibility(R.id.rest_timer, android.view.View.VISIBLE)
        views.setChronometerCountDown(R.id.rest_timer, true)
        views.setChronometer(R.id.rest_timer, elapsedNow + (rest.endAt - now), null, true)
      } else {
        views.setTextViewText(R.id.rest_label, if (big) "Rest over · next set" else "Rest over")
        views.setViewVisibility(R.id.rest_timer, android.view.View.GONE)
      }
    }
    if (big) views.setTextViewText(R.id.exercise_list, s.lines.joinToString("\n"))
    return views
  }

  private fun buildAlert(): Notification {
    val next = state?.current
    return NotificationCompat.Builder(this, CHANNEL_REST_OVER)
      .setSmallIcon(R.drawable.ic_stat_workout)
      .setContentTitle("Rest over")
      .setContentText(if (next != null) "Next set: $next" else "Next set")
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setAutoCancel(true)
      .setTimeoutAfter(15_000)
      .setVibrate(longArrayOf(0, 250, 150, 250))
      .setContentIntent(launchIntent())
      .build()
  }

  companion object {
    const val ACTION_UPDATE = "expo.modules.workoutnotification.UPDATE"
    const val ACTION_REST_MINUS = "expo.modules.workoutnotification.REST_MINUS"
    const val ACTION_REST_PLUS = "expo.modules.workoutnotification.REST_PLUS"
    const val ACTION_SKIP = "expo.modules.workoutnotification.SKIP"
    const val EXTRA_STATE = "state"

    private const val NOTIFICATION_ID = 4101
    private const val ALERT_ID = 4102
    private const val CHANNEL_ONGOING = "workout"
    private const val CHANNEL_REST_OVER = "rest_over"

    // Keep in step with app/lib/session.ts.
    private const val REST_ADJUST_SEC = 15
    private const val MIN_REST_SEC = 15
    private const val MAX_REST_SEC = 600

    @Volatile var instance: WorkoutService? = null
  }
}
