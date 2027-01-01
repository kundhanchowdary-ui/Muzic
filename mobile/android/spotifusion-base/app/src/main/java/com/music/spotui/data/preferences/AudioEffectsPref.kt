package com.music.spotui.data.preferences

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.music.spotui.di.AudioEffectsEngine
import com.music.spotui.di.LocalPlayer

/**
 * Local audio processing preferences (5-band Equalizer, Bass Boost, Volume Normalization,
 * Mono Audio, L/R Balance, and Skip Silence).
 */
object AudioEffectsPref {
    private const val PREF_NAME = "audio_effects"
    private const val KEY_EQ_ENABLED = "eq_enabled"
    private const val KEY_EQ_PRESET = "eq_preset"
    private const val KEY_EQ_BANDS = "eq_bands_mb"
    private const val KEY_BASS_BOOST = "bass_boost_strength"
    private const val KEY_VOLUME_NORM = "volume_normalization"
    private const val KEY_MONO_AUDIO = "mono_audio"
    private const val KEY_AUDIO_BALANCE = "audio_balance"
    private const val KEY_SKIP_SILENCE = "skip_silence"

    val PRESETS: LinkedHashMap<String, List<Int>> = linkedMapOf(
        "Flat" to listOf(0, 0, 0, 0, 0),
        "Bass Boost" to listOf(600, 350, 0, 100, 200),
        "Pop" to listOf(-100, 250, 450, 250, -100),
        "Rock" to listOf(450, 250, -100, 250, 500),
        "Hip-Hop" to listOf(550, 300, 0, 150, 300),
        "Vocal" to listOf(-250, 100, 500, 350, 0),
        "Acoustic" to listOf(250, 150, 200, 350, 200),
    )

    val BAND_LABELS = listOf("60 Hz", "230 Hz", "910 Hz", "3.6 kHz", "14 kHz")

    private var prefs: SharedPreferences? = null

    var eqEnabled by mutableStateOf(false)
        private set
    var eqPreset by mutableStateOf("Flat")
        private set
    var eqBandsMb by mutableStateOf(listOf(0, 0, 0, 0, 0))
        private set
    var bassBoostStrength by mutableIntStateOf(0)
        private set
    var volumeNormalization by mutableStateOf(false)
        private set
    var monoAudio by mutableStateOf(false)
        private set
    var audioBalance by mutableFloatStateOf(0f)
        private set
    var skipSilence by mutableStateOf(false)
        private set

    fun init(context: Context) {
        val p = context.applicationContext.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
        prefs = p
        reloadFromPrefs(p)
        AudioEffectsEngine.applyAll()
    }

    fun reload() {
        val p = prefs ?: return
        reloadFromPrefs(p)
        AudioEffectsEngine.applyAll()
        LocalPlayer.applyAudioSettings()
    }

    private fun reloadFromPrefs(p: SharedPreferences) {
        eqEnabled = p.getBoolean(KEY_EQ_ENABLED, false)
        eqPreset = p.getString(KEY_EQ_PRESET, "Flat") ?: "Flat"
        val rawBands = p.getString(KEY_EQ_BANDS, null)
        val parsed = rawBands?.split(',')?.mapNotNull { it.trim().toIntOrNull()?.coerceIn(-1500, 1500) }
        eqBandsMb = if (parsed != null && parsed.size == 5) parsed else listOf(0, 0, 0, 0, 0)
        bassBoostStrength = p.getInt(KEY_BASS_BOOST, 0).coerceIn(0, 1000)
        volumeNormalization = p.getBoolean(KEY_VOLUME_NORM, false)
        monoAudio = p.getBoolean(KEY_MONO_AUDIO, false)
        audioBalance = p.getFloat(KEY_AUDIO_BALANCE, 0f).coerceIn(-1f, 1f)
        skipSilence = p.getBoolean(KEY_SKIP_SILENCE, false)
    }

    @JvmName("updateEqEnabled")
    fun setEqEnabled(value: Boolean) {
        eqEnabled = value
        prefs?.edit()?.putBoolean(KEY_EQ_ENABLED, value)?.apply()
        AudioEffectsEngine.applyAll()
    }

    fun setPreset(name: String) {
        val bands = PRESETS[name] ?: return
        eqPreset = name
        eqBandsMb = bands
        prefs?.edit()
            ?.putString(KEY_EQ_PRESET, name)
            ?.putString(KEY_EQ_BANDS, bands.joinToString(","))
            ?.apply()
        AudioEffectsEngine.applyAll()
    }

    fun setBandMb(index: Int, valueMb: Int) {
        if (index !in 0..4) return
        val clamped = valueMb.coerceIn(-1500, 1500)
        val updated = eqBandsMb.toMutableList().also { it[index] = clamped }
        eqBandsMb = updated
        eqPreset = "Custom"
        prefs?.edit()
            ?.putString(KEY_EQ_PRESET, "Custom")
            ?.putString(KEY_EQ_BANDS, updated.joinToString(","))
            ?.apply()
        AudioEffectsEngine.applyAll()
    }

    fun setBassBoost(strength: Int) {
        val clamped = strength.coerceIn(0, 1000)
        bassBoostStrength = clamped
        prefs?.edit()?.putInt(KEY_BASS_BOOST, clamped)?.apply()
        AudioEffectsEngine.applyAll()
    }

    @JvmName("updateVolumeNormalization")
    fun setVolumeNormalization(value: Boolean) {
        volumeNormalization = value
        prefs?.edit()?.putBoolean(KEY_VOLUME_NORM, value)?.apply()
        AudioEffectsEngine.applyAll()
    }

    @JvmName("updateMonoAudio")
    fun setMonoAudio(value: Boolean) {
        monoAudio = value
        prefs?.edit()?.putBoolean(KEY_MONO_AUDIO, value)?.apply()
        AudioEffectsEngine.applyAll()
    }

    @JvmName("updateAudioBalance")
    fun setAudioBalance(value: Float) {
        val clamped = value.coerceIn(-1f, 1f)
        audioBalance = clamped
        prefs?.edit()?.putFloat(KEY_AUDIO_BALANCE, clamped)?.apply()
        AudioEffectsEngine.applyAll()
    }

    @JvmName("updateSkipSilence")
    fun setSkipSilence(value: Boolean) {
        skipSilence = value
        prefs?.edit()?.putBoolean(KEY_SKIP_SILENCE, value)?.apply()
        LocalPlayer.applyAudioSettings()
    }
}
