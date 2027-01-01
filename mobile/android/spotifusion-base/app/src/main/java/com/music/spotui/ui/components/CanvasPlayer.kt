package com.music.spotui.ui.components

import com.music.spotui.di.SongPlayer

/**
 * One Canvas player for the whole app: closing and reopening the player screen keeps the
 * clip loaded (and its last frame), instead of building a new player that starts from nothing.
 */
@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
object CanvasPlayer {
    private var exo: androidx.media3.exoplayer.ExoPlayer? = null
    private var url: String? = null
    private var framed: String? = null
    private val firstFrame = mutableListOf<() -> Unit>()
    private val main = android.os.Handler(android.os.Looper.getMainLooper())

    private fun isMainThread(): Boolean = android.os.Looper.myLooper() == android.os.Looper.getMainLooper()
    private inline fun onMain(crossinline block: () -> Unit) {
        if (isMainThread()) block() else main.post { block() }
    }

    /**
     * [url] is loaded and ready to draw: its first frame shows as soon as a view is attached,
     * so the player screen opens on the clip instead of the cover.
     */
    fun isReady(url: String): Boolean {
        if (this.url != url) return false
        if (framed == url) return true
        return isMainThread() && exo?.playbackState == androidx.media3.common.Player.STATE_READY
    }

    /**
     * Loads the clip of the song now playing before the player screen opens (called while
     * the mini player is on screen, so only when the app is in use). Main thread.
     */
    fun preload(context: android.content.Context, url: String) {
        onMain { get(context.applicationContext, url) }
    }

    /** The app went to the background: stop decoding the looping clip to free codec/GPU resources. */
    fun onBackground() {
        onMain {
            val player = exo ?: return@onMain
            if (player.playbackState != androidx.media3.common.Player.STATE_IDLE) player.stop()
            framed = null
        }
    }

    /** The app is on screen again: prepare the clip that was stopped in the background. */
    fun onForeground() {
        onMain {
            val player = exo ?: return@onMain
            if (url != null && player.playbackState == androidx.media3.common.Player.STATE_IDLE) player.prepare()
        }
    }

    fun get(context: android.content.Context, url: String): androidx.media3.exoplayer.ExoPlayer {
        val player = exo ?: run {
            val cached = androidx.media3.datasource.cache.CacheDataSource.Factory()
                .setCache(SongPlayer.mediaCache(context.applicationContext))
                .setUpstreamDataSourceFactory(androidx.media3.datasource.DefaultHttpDataSource.Factory())
            androidx.media3.exoplayer.ExoPlayer.Builder(context.applicationContext)
                .setAudioAttributes(androidx.media3.common.AudioAttributes.DEFAULT, false)
                .setMediaSourceFactory(androidx.media3.exoplayer.source.DefaultMediaSourceFactory(cached))
                .build().apply {
                    repeatMode = androidx.media3.common.Player.REPEAT_MODE_ALL
                    volume = 0f
                    playWhenReady = false
                    addListener(object : androidx.media3.common.Player.Listener {
                        override fun onRenderedFirstFrame() {
                            framed = this@CanvasPlayer.url
                            firstFrame.toList().forEach { it() }
                        }
                    })
                }.also { exo = it }
        }
        if (url != this.url) {
            this.url = url
            framed = null
            player.setMediaItem(androidx.media3.common.MediaItem.fromUri(url))
            player.prepare()
        }
        return player
    }

    fun onFirstFrame(listener: () -> Unit): () -> Unit {
        firstFrame += listener
        return { firstFrame -= listener }
    }
}
