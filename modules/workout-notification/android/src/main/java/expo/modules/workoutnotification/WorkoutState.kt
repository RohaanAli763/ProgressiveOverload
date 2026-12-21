package expo.modules.workoutnotification

import android.graphics.Color
import org.json.JSONException
import org.json.JSONObject

data class RestInfo(val endAt: Long, val total: Int)
data class WorkoutPalette(val surface: Int, val text: Int, val muted: Int, val accent: Int) {
  companion object {
    fun parse(json: JSONObject?): WorkoutPalette? {
      if (json == null) return null
      val surface = json.optInt("surface", -1)
      val text = json.optInt("text", -1)
      val muted = json.optInt("muted", -1)
      val accent = json.optInt("accent", -1)
      if (listOf(surface, text, muted, accent).any { it !in 0..0xFFFFFF }) return null
      return WorkoutPalette(Color.BLACK or surface, Color.BLACK or text, Color.BLACK or muted, Color.BLACK or accent)
    }
  }
}

// What the JS side (app/lib/workoutNotification.ts) sends. The clocks tick natively from the
// timestamps, so this only changes when the workout does (a set is ticked, rest starts or is adjusted).
data class WorkoutState(
  val title: String,
  val startedAt: Long, // ms, wall clock
  val current: String?, // first exercise that is not fully done
  val doneSets: Int,
  val totalSets: Int,
  val rest: RestInfo?,
  val restDuration: Int, // seconds
  val lines: List<String>, // the exercise list, already formatted by JS
  val palette: WorkoutPalette?
) {
  companion object {
    fun parse(json: String): WorkoutState? = try {
      val o = JSONObject(json)
      val rest = o.optJSONObject("rest")?.let { RestInfo(it.getLong("endAt"), it.getInt("total")) }
      val lines = o.optJSONArray("lines")?.let { array -> List(array.length()) { array.getString(it) } } ?: emptyList()
      WorkoutState(
        title = o.getString("title"),
        startedAt = o.getLong("startedAt"),
        current = if (o.isNull("current")) null else o.getString("current"),
        doneSets = o.getInt("doneSets"),
        totalSets = o.getInt("totalSets"),
        rest = rest,
        restDuration = o.getInt("restDuration"),
        lines = lines,
        palette = WorkoutPalette.parse(o.optJSONObject("palette"))
      )
    } catch (e: JSONException) {
      null
    }
  }
}
