package expo.modules.workoutnotification

import org.json.JSONException
import org.json.JSONObject

data class RestInfo(val endAt: Long, val total: Int)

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
  val lines: List<String> // the exercise list, already formatted by JS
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
        lines = lines
      )
    } catch (e: JSONException) {
      null
    }
  }
}
