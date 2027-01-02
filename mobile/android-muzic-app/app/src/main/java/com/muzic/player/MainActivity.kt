package com.muzic.player

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLDecoder
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var server: LocalMuzicServer
    private val dlPool = Executors.newSingleThreadExecutor()

    private inner class MuzicBridge {
        @JavascriptInterface
        fun updatePlayback(
            title: String,
            artist: String,
            artwork: String,
            isPlaying: Boolean,
            durationMs: Double,
            positionMs: Double,
        ) {
            val svc = Intent(this@MainActivity, MuzicMediaService::class.java).apply {
                action = MuzicMediaService.ACTION_UPDATE
                putExtra("title", title)
                putExtra("artist", artist)
                putExtra("artwork", artwork)
                putExtra("isPlaying", isPlaying)
                putExtra("durationMs", durationMs.toLong().coerceAtLeast(0L))
                putExtra("positionMs", positionMs.toLong().coerceAtLeast(0L))
            }
            try {
                if (MuzicMediaService.isRunning || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                    startService(svc)
                } else {
                    startForegroundService(svc)
                }
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun clearPlayback() {
            try {
                stopService(Intent(this@MainActivity, MuzicMediaService::class.java))
            } catch (_: Exception) {
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Ask once for notification permission on Android 13+ so Spotify-style lock-screen controls appear.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1001)
            }
        }

        server = LocalMuzicServer(applicationContext.assets)
        val port = server.start()
        val baseUrl = "http://127.0.0.1:$port"

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#DDF0FF"))
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            root.setOnApplyWindowInsetsListener { v, insets ->
                val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
                insets
            }
        }

        webView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            setBackgroundColor(Color.parseColor("#DDF0FF"))
            overScrollMode = View.OVER_SCROLL_NEVER

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                allowFileAccess = false
                allowContentAccess = true
                cacheMode = WebSettings.LOAD_DEFAULT
                useWideViewPort = false
                loadWithOverviewMode = false
                textZoom = 100
                setSupportZoom(false)
                userAgentString = "$userAgentString MuzicAndroid/1.1"
            }

            addJavascriptInterface(MuzicBridge(), "MuzicNative")

            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)

            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val uri = request?.url ?: return false
                    val host = uri.host ?: return false
                    if (host == "127.0.0.1" || host == "localhost") return false
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        true
                    } catch (_: Exception) {
                        false
                    }
                }
            }

            setDownloadListener { url, _, contentDisposition, mimeType, _ ->
                if (url.startsWith("http://127.0.0.1:") || url.startsWith("https://")) {
                    val name = extractFileName(url, contentDisposition, mimeType)
                    downloadToDevice(url, name, mimeType.ifBlank { "audio/mp4" })
                }
            }
        }

        MuzicMediaService.commandListener = { cmd ->
            runOnUiThread {
                if (this::webView.isInitialized) {
                    val safe = cmd.replace("'", "")
                    webView.evaluateJavascript("window.__muzicMediaCmd && window.__muzicMediaCmd('$safe')", null)
                }
            }
        }

        root.addView(webView)
        setContentView(root)
        webView.loadUrl("$baseUrl/")
    }

    private fun extractFileName(url: String, contentDisposition: String?, mimeType: String?): String {
        val fromHeader = contentDisposition?.let { cd ->
            Regex("filename=\"?([^\";]+)\"?", RegexOption.IGNORE_CASE).find(cd)?.groupValues?.getOrNull(1)
        }
        val fromQuery = try {
            Uri.parse(url).getQueryParameter("name")?.let { URLDecoder.decode(it, "UTF-8") }
        } catch (_: Exception) {
            null
        }
        val raw = (fromHeader ?: fromQuery ?: "Muzic-Track").replace(Regex("[^a-zA-Z0-9 ._-]"), "_").trim()
        val ext = when {
            raw.endsWith(".m4a", true) || raw.endsWith(".mp4", true) || raw.endsWith(".mp3", true) || raw.endsWith(".apk", true) -> ""
            mimeType?.contains("mpeg") == true -> ".mp3"
            mimeType?.contains("android.package") == true -> ".apk"
            else -> ".m4a"
        }
        return if (raw.isEmpty()) "Muzic-Track.m4a" else "$raw$ext"
    }

    private fun downloadToDevice(url: String, fileName: String, mimeType: String) {
        runOnUiThread {
            Toast.makeText(this, "Downloading $fileName…", Toast.LENGTH_SHORT).show()
        }
        dlPool.execute {
            try {
                val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15000
                    readTimeout = 60000
                    instanceFollowRedirects = true
                }
                if (conn.responseCode !in 200..299) {
                    runOnUiThread { Toast.makeText(this, "Download failed (${conn.responseCode})", Toast.LENGTH_SHORT).show() }
                    return@execute
                }
                val finalMime = conn.contentType?.substringBefore(';')?.trim()?.ifBlank { mimeType } ?: mimeType
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                        put(MediaStore.Downloads.MIME_TYPE, finalMime)
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                        put(MediaStore.Downloads.IS_PENDING, 1)
                    }
                    val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                        ?: throw IllegalStateException("Could not create download entry")
                    contentResolver.openOutputStream(uri)?.use { out ->
                        conn.inputStream.use { input -> input.copyTo(out) }
                    }
                    values.clear()
                    values.put(MediaStore.Downloads.IS_PENDING, 0)
                    contentResolver.update(uri, values, null, null)
                } else {
                    @Suppress("DEPRECATION")
                    val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                    dir.mkdirs()
                    FileOutputStream(File(dir, fileName)).use { out ->
                        conn.inputStream.use { input -> input.copyTo(out) }
                    }
                }
                conn.disconnect()
                runOnUiThread {
                    Toast.makeText(this, "Saved to Downloads: $fileName", Toast.LENGTH_LONG).show()
                }
            } catch (e: Exception) {
                runOnUiThread {
                    Toast.makeText(this, "Download error: ${e.message ?: "unknown"}", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (this::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    override fun onPause() {
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onDestroy() {
        MuzicMediaService.commandListener = null
        CookieManager.getInstance().flush()
        try { stopService(Intent(this, MuzicMediaService::class.java)) } catch (_: Exception) {}
        dlPool.shutdownNow()
        if (this::server.isInitialized) server.stop()
        if (this::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
