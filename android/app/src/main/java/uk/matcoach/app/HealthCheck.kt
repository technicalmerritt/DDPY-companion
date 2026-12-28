package uk.matcoach.app

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.temporal.ChronoUnit
import kotlin.reflect.KClass

/**
 * A read-only look at Health Connect: for each kind of data, how many records the last 14 days hold
 * and which apps wrote them. Nothing is stored. This tells us what Garmin and Cronometer really provide.
 */
object HealthCheck {
    private const val DAYS = 14L
    private val TYPES: List<Pair<String, KClass<out Record>>> = listOf(
        "Sleep" to SleepSessionRecord::class,
        "Heart rate variability" to HeartRateVariabilityRmssdRecord::class,
        "Resting heart rate" to RestingHeartRateRecord::class,
        "Heart rate" to HeartRateRecord::class,
        "Exercise sessions" to ExerciseSessionRecord::class,
        "Food" to NutritionRecord::class,
        "Weight" to WeightRecord::class,
        "Total calories burned" to TotalCaloriesBurnedRecord::class,
        "Active calories burned" to ActiveCaloriesBurnedRecord::class,
        "Steps" to StepsRecord::class,
    )
    val PERMISSIONS: Set<String> = TYPES.map { HealthPermission.getReadPermission(it.second) }.toSet()

    suspend fun run(context: Context): String {
        val client = HealthConnectClient.getOrCreate(context)
        val granted = client.permissionController.getGrantedPermissions()
        val range = TimeRangeFilter.between(Instant.now().minus(DAYS, ChronoUnit.DAYS), Instant.now())
        val out = JSONArray()
        for ((name, type) in TYPES) {
            val row = JSONObject().put("name", name).put("count", 0).put("more", false).put("apps", JSONArray())
            if (HealthPermission.getReadPermission(type) !in granted) row.put("error", "permission not given")
            else try {
                @Suppress("UNCHECKED_CAST")
                val page = client.readRecords(ReadRecordsRequest(type as KClass<Record>, range, pageSize = 1000))
                val apps = page.records.map { it.metadata.dataOrigin.packageName }.distinct().map { appName(context, it) }
                row.put("count", page.records.size).put("more", !page.pageToken.isNullOrEmpty()).put("apps", JSONArray(apps))
            } catch (e: Exception) { row.put("error", e.message ?: "unknown error") }
            out.put(row)
        }
        return JSONObject().put("days", DAYS).put("types", out).toString()
    }

    private fun appName(context: Context, pkg: String): String = try {
        context.packageManager.getApplicationLabel(context.packageManager.getApplicationInfo(pkg, 0)).toString()
    } catch (e: Exception) { pkg }
}
