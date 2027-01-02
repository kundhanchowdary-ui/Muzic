package com.muzic.player

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.IBinder
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Foreground MediaSession service displaying Spotify-style persistent top notification
 * and lock-screen playback controls (album art, title, artist, previous, play/pause, next, seek).
 */
class MuzicMediaService : Service() {
    companion object {
        const val CHANNEL_ID = "muzic_playback_channel"
        const val NOTIF_ID = 41731
        const val ACTION_UPDATE = "com.muzic.player.ACTION_UPDATE"
        const val ACTION_STOP = "com.muzic.player.ACTION_STOP"
        const val ACTION_PLAY = "com.muzic.player.ACTION_PLAY"
        const val ACTION_PAUSE = "com.muzic.player.ACTION_PAUSE"
        const val ACTION_NEXT = "com.muzic.player.ACTION_NEXT"
        const val ACTION_PREV = "com.muzic.player.ACTION_PREV"

        @Volatile
        var commandListener: ((String) -> Unit)? = null

        @Volatile
        var isRunning: Boolean = false
    }

    private lateinit var session: MediaSession
    private lateinit var notifManager: NotificationManager
    private val artPool = Executors.newSingleThreadExecutor()
    @Volatile private var lastArtUrl: String = ""
    @Volatile private var cachedArt: Bitmap? = null
    private var currentTitle: String = "Muzic"
    private var currentArtist: String = ""
    private var currentPlaying: Boolean = false
    private var currentDurationMs: Long = 0L
    private var currentPositionMs: Long = 0L

    override fun onCreate() {
        super.onCreate()
        notifManager = getSystemService(NotificationManager::class.java)
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Muzic Playback Controls",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Shows the currently playing song and lock-screen controls"
            setShowBadge(false)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }
        notifManager.createNotificationChannel(channel)
        isRunning = true

        session = MediaSession(this, "MuzicMediaSession").apply {
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() { commandListener?.invoke("play") }
                override fun onPause() { commandListener?.invoke("pause") }
                override fun onSkipToNext() { commandListener?.invoke("next") }
                override fun onSkipToPrevious() { commandListener?.invoke("prev") }
                override fun onSeekTo(pos: Long) { commandListener?.invoke("seek:$pos") }
                override fun onStop() {
                    commandListener?.invoke("pause")
                    stopForeground(STOP_FOREGROUND_REMOVE)
                    stopSelf()
                }
            })
            isActive = true
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_PLAY -> {
                commandListener?.invoke("play")
                return START_NOT_STICKY
            }
            ACTION_PAUSE -> {
                commandListener?.invoke("pause")
                return START_NOT_STICKY
            }
            ACTION_NEXT -> {
                commandListener?.invoke("next")
                return START_NOT_STICKY
            }
            ACTION_PREV -> {
                commandListener?.invoke("prev")
                return START_NOT_STICKY
            }
            ACTION_STOP -> {
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_UPDATE -> {
                currentTitle = intent.getStringExtra("title").orEmpty().ifBlank { "Muzic" }
                currentArtist = intent.getStringExtra("artist").orEmpty()
                val artUrl = intent.getStringExtra("artwork").orEmpty()
                currentPlaying = intent.getBooleanExtra("isPlaying", false)
                currentDurationMs = intent.getLongExtra("durationMs", 0L)
                currentPositionMs = intent.getLongExtra("positionMs", 0L)

                pushMediaSessionState()
                val notification = buildNotification()
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
                } else {
                    startForeground(NOTIF_ID, notification)
                }

                if (artUrl.startsWith("http") && artUrl != lastArtUrl) {
                    lastArtUrl = artUrl
                    artPool.execute {
                        val bmp = fetchBitmap(artUrl)
                        if (bmp != null && lastArtUrl == artUrl) {
                            cachedArt = bmp
                            pushMediaSessionState()
                            notifManager.notify(NOTIF_ID, buildNotification())
                        }
                    }
                }
            }
        }
        return START_NOT_STICKY
    }

    private fun pushMediaSessionState() {
        val stateCode = if (currentPlaying) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED
        val actions = PlaybackState.ACTION_PLAY or
            PlaybackState.ACTION_PAUSE or
            PlaybackState.ACTION_PLAY_PAUSE or
            PlaybackState.ACTION_SKIP_TO_NEXT or
            PlaybackState.ACTION_SKIP_TO_PREVIOUS or
            PlaybackState.ACTION_SEEK_TO
        val state = PlaybackState.Builder()
            .setActions(actions)
            .setState(stateCode, currentPositionMs, if (currentPlaying) 1f else 0f)
            .build()
        session.setPlaybackState(state)

        val metaBuilder = MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, currentDurationMs)
        cachedArt?.let {
            metaBuilder.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, it)
            metaBuilder.putBitmap(MediaMetadata.METADATA_KEY_ART, it)
        }
        session.setMetadata(metaBuilder.build())
    }

    private fun buildNotification(): Notification {
        val piFlags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            piFlags,
        )
        val prevPi = PendingIntent.getService(this, 1, Intent(this, MuzicMediaService::class.java).setAction(ACTION_PREV), piFlags)
        val toggleAction = if (currentPlaying) ACTION_PAUSE else ACTION_PLAY
        val toggleIcon = if (currentPlaying) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play
        val toggleLabel = if (currentPlaying) "Pause" else "Play"
        val togglePi = PendingIntent.getService(this, 2, Intent(this, MuzicMediaService::class.java).setAction(toggleAction), piFlags)
        val nextPi = PendingIntent.getService(this, 3, Intent(this, MuzicMediaService::class.java).setAction(ACTION_NEXT), piFlags)

        val style = Notification.MediaStyle()
            .setMediaSession(session.sessionToken)
            .setShowActionsInCompactView(0, 1, 2)

        val builder = Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher_monochrome)
            .setContentTitle(currentTitle)
            .setContentText(currentArtist.ifBlank { "Muzic" })
            .setContentIntent(openIntent)
            .setOngoing(currentPlaying)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setStyle(style)
            .addAction(Notification.Action.Builder(android.R.drawable.ic_media_previous, "Previous", prevPi).build())
            .addAction(Notification.Action.Builder(toggleIcon, toggleLabel, togglePi).build())
            .addAction(Notification.Action.Builder(android.R.drawable.ic_media_next, "Next", nextPi).build())
        cachedArt?.let { builder.setLargeIcon(it) }
        return builder.build()
    }

    private fun fetchBitmap(url: String): Bitmap? = try {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 5000
            readTimeout = 5000
            instanceFollowRedirects = true
        }
        try {
            if (conn.responseCode in 200..299) {
                conn.inputStream.use { BitmapFactory.decodeStream(it) }
            } else {
                null
            }
        } finally {
            conn.disconnect()
        }
    } catch (_: Exception) {
        null
    }

    override fun onDestroy() {
        isRunning = false
        artPool.shutdownNow()
        if (this::session.isInitialized) {
            session.isActive = false
            session.release()
        }
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
