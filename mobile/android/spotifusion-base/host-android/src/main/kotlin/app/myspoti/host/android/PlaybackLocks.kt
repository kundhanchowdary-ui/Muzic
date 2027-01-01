package app.myspoti.host.android

/**
 * Decides which locks [PlaybackService] holds based on playback state (ported from kota-zo/Orpheon):
 *
 * - CPU wake lock while this phone makes sound (or sits in the short pause grace between tracks),
 *   so background timers and switching apps do not stall audio. Released when a remote Connect
 *   device plays instead of this phone.
 * - Wi-Fi lock only while a network stream is actively loading (track start, seek, buffering) plus
 *   [wifiHoldMs] afterward, never for local/downloaded files (`local:*`).
 */
internal class PlaybackLocks(private val wifiHoldMs: Long = WIFI_HOLD_MS) {
    data class Held(val cpu: Boolean, val wifi: Boolean, val recheckInMs: Long? = null)

    private var loadAt = NEVER
    private var lastId: String? = null
    private var lastBuffering = false
    private var lastPositionMs = 0L
    private var lastAt = 0L
    private var lastRunning = false

    fun noteLoad(now: Long) { loadAt = now }

    fun decide(info: NowPlayingInfo?, sounding: Boolean, remote: Boolean, now: Long): Held {
        if (info == null || !sounding || remote) {
            lastId = null
            lastBuffering = false
            return Held(cpu = false, wifi = false)
        }
        val expected = lastPositionMs + if (lastRunning) now - lastAt else 0L
        val jumped = lastId == info.id && kotlin.math.abs(info.positionMs - expected) > SEEK_JUMP_MS
        if (info.id != lastId || jumped || info.buffering || lastBuffering) loadAt = now
        lastId = info.id
        lastBuffering = info.buffering
        lastPositionMs = info.positionMs
        lastAt = now
        lastRunning = info.playing && !info.buffering
        val streamed = !info.id.startsWith("local:")
        if (!streamed) return Held(cpu = true, wifi = false)
        if (info.buffering) return Held(cpu = true, wifi = true)
        val left = loadAt + wifiHoldMs - now
        return if (left > 0) Held(cpu = true, wifi = true, recheckInMs = left) else Held(cpu = true, wifi = false)
    }

    companion object {
        const val WIFI_HOLD_MS = 20_000L
        const val SEEK_JUMP_MS = 2_000L
        private const val NEVER = Long.MIN_VALUE / 4
    }
}
