package com.music.spotui.data.preferences

import android.content.Context
import android.content.SharedPreferences
import app.myspoti.power.EnergySettings
import org.json.JSONObject

/**
 * Exports and restores non-sensitive Spotifusion preferences as a portable JSON file.
 * Account login state, cookies, and API keys (such as `spicy_key`) are intentionally excluded.
 */
object SettingsBackup {
    private const val BACKUP_VERSION = 1

    private val PREF_FILES = listOf(
        "audio_effects",
        "energy_settings",
        "cache_settings_prefs",
        "settings_prefs",
        "spicy_lyrics_prefs",
        "LosslessPref",
    )

    private val EXCLUDED_KEYS = setOf(
        "spicy_key",
        "LoggedIn",
        "CurrentAccountName",
        "install_id",
    )

    fun exportJson(context: Context): String {
        val root = JSONObject()
        root.put("app", "Spotifusion")
        root.put("version", BACKUP_VERSION)

        val buckets = JSONObject()
        for (prefName in PREF_FILES) {
            val prefs = context.applicationContext.getSharedPreferences(prefName, Context.MODE_PRIVATE)
            val entries = JSONObject()
            for ((k, v) in prefs.all) {
                if (k in EXCLUDED_KEYS || v == null) continue
                val typed = JSONObject()
                when (v) {
                    is Boolean -> { typed.put("t", "b"); typed.put("v", v) }
                    is Int -> { typed.put("t", "i"); typed.put("v", v) }
                    is Long -> { typed.put("t", "l"); typed.put("v", v) }
                    is Float -> { typed.put("t", "f"); typed.put("v", v.toDouble()) }
                    is String -> { typed.put("t", "s"); typed.put("v", v) }
                    else -> continue
                }
                entries.put(k, typed)
            }
            buckets.put(prefName, entries)
        }
        root.put("preferences", buckets)
        return root.toString(2)
    }

    /** Restores preferences from a JSON backup created by [exportJson]. Returns number of restored keys. */
    fun importJson(context: Context, json: String): Int {
        val root = JSONObject(json)
        val buckets = root.optJSONObject("preferences") ?: error("Invalid backup file (missing preferences)")
        var restored = 0

        for (prefName in PREF_FILES) {
            val entries = buckets.optJSONObject(prefName) ?: continue
            val prefs: SharedPreferences = context.applicationContext.getSharedPreferences(prefName, Context.MODE_PRIVATE)
            val editor = prefs.edit()
            val keys = entries.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                if (k in EXCLUDED_KEYS) continue
                val typed = entries.optJSONObject(k) ?: continue
                when (typed.optString("t")) {
                    "b" -> { editor.putBoolean(k, typed.optBoolean("v")); restored++ }
                    "i" -> { editor.putInt(k, typed.optInt("v")); restored++ }
                    "l" -> { editor.putLong(k, typed.optLong("v")); restored++ }
                    "f" -> { editor.putFloat(k, typed.optDouble("v").toFloat()); restored++ }
                    "s" -> { editor.putString(k, typed.optString("v")); restored++ }
                }
            }
            editor.apply()
        }

        // Refresh in-memory Compose state objects that read from SharedPreferences.
        val appCtx = context.applicationContext
        runCatching { AudioEffectsPref.reload() }
        runCatching { EnergySettings.init(appCtx) }
        return restored
    }
}
