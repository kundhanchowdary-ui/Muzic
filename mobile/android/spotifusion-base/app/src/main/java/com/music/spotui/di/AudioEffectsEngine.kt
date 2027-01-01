package com.music.spotui.di

import android.content.Context
import android.content.Intent
import android.media.audiofx.AudioEffect
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.media.audiofx.LoudnessEnhancer
import android.widget.Toast
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import com.music.spotui.data.preferences.AudioEffectsPref
import java.nio.ByteBuffer
import kotlin.math.roundToInt

/**
 * Manages Android audio effects (Equalizer, BassBoost, LoudnessEnhancer) and the
 * ExoPlayer Mono / Left-Right Balance PCM processor.
 */
object AudioEffectsEngine {
    private var attachedSessionId: Int = C.AUDIO_SESSION_ID_UNSET
    private var equalizer: Equalizer? = null
    private var bassBoost: BassBoost? = null
    private var loudnessEnhancer: LoudnessEnhancer? = null

    @OptIn(UnstableApi::class)
    val monoBalanceProcessor = MonoBalanceAudioProcessor()

    fun attachSession(sessionId: Int) {
        val resolved = if (sessionId > 0) sessionId else 0
        if (resolved == attachedSessionId && (equalizer != null || bassBoost != null || loudnessEnhancer != null)) {
            applyAll()
            return
        }
        releaseEffects()
        attachedSessionId = resolved
        runCatching { equalizer = Equalizer(0, resolved) }
        runCatching { bassBoost = BassBoost(0, resolved) }
        runCatching { loudnessEnhancer = LoudnessEnhancer(resolved) }
        applyAll()
    }

    fun applyAll() {
        applyEqualizer()
        applyBassBoost()
        applyLoudness()
    }

    private fun applyEqualizer() {
        val eq = equalizer ?: return
        runCatching {
            val on = AudioEffectsPref.eqEnabled
            eq.enabled = on
            if (!on) return@runCatching
            val bandsCount = eq.numberOfBands.toInt()
            if (bandsCount <= 0) return@runCatching
            val range = eq.bandLevelRange
            val minMb = range[0].toInt()
            val maxMb = range[1].toInt()
            val uiBands = AudioEffectsPref.eqBandsMb
            for (i in 0 until bandsCount) {
                val mappedIndex = if (bandsCount == 1) 0 else ((i.toFloat() / (bandsCount - 1)) * 4f).roundToInt().coerceIn(0, 4)
                val target = uiBands[mappedIndex].coerceIn(minMb, maxMb).toShort()
                eq.setBandLevel(i.toShort(), target)
            }
        }
    }

    private fun applyBassBoost() {
        val bb = bassBoost ?: return
        runCatching {
            val strength = AudioEffectsPref.bassBoostStrength.coerceIn(0, 1000)
            val on = AudioEffectsPref.eqEnabled && strength > 0
            bb.enabled = on
            if (on && bb.strengthSupported) bb.setStrength(strength.toShort())
        }
    }

    private fun applyLoudness() {
        val le = loudnessEnhancer ?: return
        runCatching {
            val on = AudioEffectsPref.volumeNormalization
            le.enabled = on
            // Gentle +3.0 dB target lift for consistent quiet-track loudness when enabled.
            le.setTargetGain(if (on) 300 else 0)
        }
    }

    fun releaseEffects() {
        runCatching { equalizer?.release() }
        runCatching { bassBoost?.release() }
        runCatching { loudnessEnhancer?.release() }
        equalizer = null
        bassBoost = null
        loudnessEnhancer = null
    }

    fun openSystemEqualizer(context: Context) {
        val intent = Intent(AudioEffect.ACTION_DISPLAY_AUDIO_EFFECT_CONTROL_PANEL).apply {
            val session = if (attachedSessionId > 0) attachedSessionId else 0
            putExtra(AudioEffect.EXTRA_AUDIO_SESSION, session)
            putExtra(AudioEffect.EXTRA_PACKAGE_NAME, context.packageName)
            putExtra(AudioEffect.EXTRA_CONTENT_TYPE, AudioEffect.CONTENT_TYPE_MUSIC)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val started = runCatching { context.startActivity(intent); true }.getOrDefault(false)
        if (!started) {
            Toast.makeText(context, "No system equalizer found on this device", Toast.LENGTH_SHORT).show()
        }
    }
}

/**
 * Media3 PCM processor implementing Mono downmix and Left/Right stereo balance
 * for local/downloaded/podcast ExoPlayer playback.
 */
@OptIn(UnstableApi::class)
class MonoBalanceAudioProcessor : BaseAudioProcessor() {
    override fun onConfigure(inputAudioFormat: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat {
        return if (inputAudioFormat.encoding == C.ENCODING_PCM_16BIT && inputAudioFormat.channelCount == 2) {
            inputAudioFormat
        } else {
            AudioProcessor.AudioFormat.NOT_SET
        }
    }

    override fun queueInput(inputBuffer: ByteBuffer) {
        val remaining = inputBuffer.remaining()
        if (remaining == 0) return

        val mono = AudioEffectsPref.monoAudio
        val balance = AudioEffectsPref.audioBalance.coerceIn(-1f, 1f)
        val out = replaceOutputBuffer(remaining)

        if (!mono && kotlin.math.abs(balance) < 0.01f) {
            out.put(inputBuffer)
            out.flip()
            return
        }

        val leftGain = if (balance > 0f) (1f - balance).coerceIn(0f, 1f) else 1f
        val rightGain = if (balance < 0f) (1f + balance).coerceIn(0f, 1f) else 1f

        val frames = remaining / 4
        for (i in 0 until frames) {
            val rawL = inputBuffer.short.toInt()
            val rawR = inputBuffer.short.toInt()
            val baseL = if (mono) (rawL + rawR) / 2 else rawL
            val baseR = if (mono) (rawL + rawR) / 2 else rawR
            val finalL = (baseL * leftGain).toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
            val finalR = (baseR * rightGain).toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
            out.putShort(finalL)
            out.putShort(finalR)
        }
        // Copy any trailing byte if buffer length wasn't a multiple of 4.
        while (inputBuffer.hasRemaining()) out.put(inputBuffer.get())
        out.flip()
    }
}
