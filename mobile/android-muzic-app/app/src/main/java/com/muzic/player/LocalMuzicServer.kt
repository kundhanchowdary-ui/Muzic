package com.muzic.player

import android.content.res.AssetManager
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.net.URLDecoder
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Lightweight embedded HTTP/1.1 server on 127.0.0.1 serving the exact Muzic React dist bundle
 * alongside native Kotlin API endpoints and HTTP Range audio streaming.
 */
class LocalMuzicServer(private val assets: AssetManager) {
    private val running = AtomicBoolean(false)
    private val pool = Executors.newCachedThreadPool()
    private val api = MuzicApiService()
    private var serverSocket: ServerSocket? = null

    fun start(): Int {
        // Bind a fixed loopback port so WebView keeps one stable origin (preserving localStorage/onboarding/playlists across launches).
        var bound: ServerSocket? = null
        val loopback = InetAddress.getByName("127.0.0.1")
        for (port in 41731..41736) {
            try {
                bound = ServerSocket(port, 64, loopback)
                break
            } catch (_: Exception) {
            }
        }
        val socket = bound ?: ServerSocket(0, 64, loopback)
        serverSocket = socket
        running.set(true)
        pool.execute {
            while (running.get()) {
                try {
                    val client = socket.accept()
                    pool.execute { handleClient(client) }
                } catch (_: Exception) {
                    if (!running.get()) break
                }
            }
        }
        return socket.localPort
    }

    fun stop() {
        running.set(false)
        try {
            serverSocket?.close()
        } catch (_: Exception) {
        }
        pool.shutdownNow()
    }

    private fun handleClient(socket: Socket) {
        socket.use { s ->
            try {
                s.soTimeout = 30000
                val input = BufferedInputStream(s.getInputStream())
                val output = BufferedOutputStream(s.getOutputStream())

                val reqLine = readLineAscii(input) ?: return
                val parts = reqLine.split(" ")
                if (parts.size < 2) return
                val method = parts[0].uppercase()
                val fullTarget = parts[1]

                val headers = HashMap<String, String>()
                while (true) {
                    val line = readLineAscii(input) ?: break
                    if (line.isEmpty()) break
                    val colon = line.indexOf(':')
                    if (colon > 0) {
                        headers[line.substring(0, colon).trim().lowercase()] = line.substring(colon + 1).trim()
                    }
                }

                val contentLength = headers["content-length"]?.toIntOrNull() ?: 0
                val bodyBytes = if (contentLength in 1..2_500_000) readExactBytes(input, contentLength) else ByteArray(0)
                val bodyText = String(bodyBytes, Charsets.UTF_8)

                val qIdx = fullTarget.indexOf('?')
                val path = if (qIdx >= 0) fullTarget.substring(0, qIdx) else fullTarget
                val query = parseQuery(if (qIdx >= 0) fullTarget.substring(qIdx + 1) else "")

                if (method == "OPTIONS") {
                    sendResponse(output, 204, "No Content", "text/plain", ByteArray(0))
                    return
                }

                if (path.startsWith("/api/")) {
                    routeApi(method, path, query, headers, bodyText, output)
                } else {
                    serveAsset(path, output)
                }
            } catch (_: Exception) {
            }
        }
    }

    private fun routeApi(
        method: String,
        path: String,
        query: Map<String, String>,
        headers: Map<String, String>,
        bodyText: String,
        out: OutputStream,
    ) {
        try {
            when {
                path == "/api/health" -> sendJson(out, 200, api.health())
                path == "/api/home" -> {
                    val langs = query["languages"].orEmpty().split(',').map { it.trim() }.filter { it.isNotEmpty() }
                    sendJson(out, 200, api.home(langs))
                }
                path == "/api/personalized-feed" && method == "POST" -> {
                    val json = if (bodyText.isNotBlank()) JSONObject(bodyText) else JSONObject()
                    sendJson(out, 200, api.personalizedFeed(json))
                }
                path == "/api/search" -> sendJson(
                    out,
                    200,
                    api.search(
                        q = query["q"].orEmpty(),
                        page = query["page"]?.toIntOrNull()?.coerceAtLeast(1) ?: 1,
                        langFilter = query["lang"].orEmpty(),
                        genreFilter = query["genre"].orEmpty(),
                        latestOnly = query["latest"] == "1",
                    ),
                )
                path.startsWith("/api/collection/") -> {
                    val id = decodePath(path.removePrefix("/api/collection/"))
                    sendJson(out, 200, api.collection(id))
                }
                path == "/api/related" -> sendJson(
                    out,
                    200,
                    api.related(
                        title = query["title"].orEmpty(),
                        artist = query["artist"].orEmpty(),
                        page = query["page"]?.toIntOrNull()?.coerceAtLeast(1) ?: 1,
                        latestOnly = query["latest"] == "1",
                    ),
                )
                path == "/api/lyrics" -> sendJson(
                    out,
                    200,
                    api.lyrics(query["title"].orEmpty(), query["artist"].orEmpty(), query["duration"]?.toDoubleOrNull()?.toInt() ?: 0),
                )
                path == "/api/radio" -> sendJson(out, 200, api.radio(query["q"].orEmpty(), query["tag"].orEmpty()))
                path.startsWith("/api/stream/") -> {
                    val videoId = decodePath(path.removePrefix("/api/stream/"))
                    proxyStream(videoId, query, headers["range"], false, "muzic-track", out)
                }
                path.startsWith("/api/download/") -> {
                    val videoId = decodePath(path.removePrefix("/api/download/"))
                    proxyStream(videoId, query, headers["range"], true, query["name"] ?: videoId, out)
                }
                path == "/api/import/url" && method == "POST" -> {
                    val json = if (bodyText.isNotBlank()) JSONObject(bodyText) else JSONObject()
                    sendJson(out, 200, api.importUrl(json.optString("url")))
                }
                path == "/api/import/csv" && method == "POST" -> {
                    val json = if (bodyText.isNotBlank()) JSONObject(bodyText) else JSONObject()
                    sendJson(out, 200, api.importCsv(json.optString("csv"), json.optString("name", "Imported Library")))
                }
                path == "/api/import/spotify-session" && method == "POST" -> {
                    sendJson(
                        out,
                        400,
                        JSONObject().put(
                            "error",
                            "In standalone APK, import via Spotify playlist URL or Exportify CSV for instant zero-key sync.",
                        ),
                    )
                }
                path == "/api/auth/spotify/status" -> sendJson(out, 200, JSONObject().put("oauthConfigured", false))
                path == "/api/addons/probe" && method == "POST" -> {
                    val json = if (bodyText.isNotBlank()) JSONObject(bodyText) else JSONObject()
                    sendJson(out, 200, api.probeAddon(json.optString("url")))
                }
                else -> sendJson(out, 404, JSONObject().put("error", "Not found: $path"))
            }
        } catch (e: Exception) {
            sendJson(out, 500, JSONObject().put("error", e.message ?: "Server error"))
        }
    }

    private fun proxyStream(
        videoId: String,
        query: Map<String, String>,
        rangeHeader: String?,
        asDownload: Boolean,
        fileName: String,
        out: OutputStream,
    ) {
        val resolved = api.resolveAudioStream(
            videoId,
            query["title"],
            query["artist"],
            query["duration"]?.toDoubleOrNull()?.toInt() ?: 0,
        )
        if (resolved == null) {
            sendJson(out, 502, JSONObject().put("error", "Upstream stream unavailable for this track. Try another song or Radio."))
            return
        }

        val conn = (URL(resolved.url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15000
            readTimeout = 0 // Never abort mid-song streaming.
            instanceFollowRedirects = true
            setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36")
            if (!rangeHeader.isNullOrBlank()) setRequestProperty("Range", rangeHeader)
        }

        try {
            val code = conn.responseCode
            if (code !in 200..206) {
                sendJson(out, 502, JSONObject().put("error", "Upstream audio returned HTTP $code"))
                return
            }
            val reason = if (code == 206) "Partial Content" else "OK"
            val ctype = conn.contentType?.substringBefore(';')?.trim()?.ifBlank { resolved.mime } ?: resolved.mime
            val sb = StringBuilder()
            sb.append("HTTP/1.1 $code $reason\r\n")
            sb.append("Content-Type: $ctype\r\n")
            sb.append("Accept-Ranges: bytes\r\n")
            sb.append("Cache-Control: no-store\r\n")
            sb.append("Access-Control-Allow-Origin: *\r\n")
            conn.getHeaderField("Content-Length")?.let { sb.append("Content-Length: $it\r\n") }
            conn.getHeaderField("Content-Range")?.let { sb.append("Content-Range: $it\r\n") }
            if (asDownload) {
                val safe = fileName.replace(Regex("[^a-zA-Z0-9 ._-]"), "_").trim().ifBlank { "muzic-track" }
                val ext = if (ctype.contains("mpeg")) "mp3" else if (ctype.contains("webm")) "webm" else "m4a"
                val finalName = if (safe.contains('.')) safe else "$safe.$ext"
                sb.append("Content-Disposition: attachment; filename=\"$finalName\"\r\n")
            }
            sb.append("Connection: close\r\n\r\n")
            out.write(sb.toString().toByteArray(Charsets.ISO_8859_1))
            out.flush()

            conn.inputStream.use { input ->
                val buf = ByteArray(32 * 1024)
                while (true) {
                    val n = input.read(buf)
                    if (n <= 0) break
                    out.write(buf, 0, n)
                }
                out.flush()
            }
        } finally {
            conn.disconnect()
        }
    }

    private fun serveAsset(rawPath: String, out: OutputStream) {
        val clean = decodePath(rawPath).trimStart('/').replace("..", "")
        val target = if (clean.isEmpty()) "index.html" else clean
        val assetPath = "web/$target"
        val bytes = try {
            assets.open(assetPath).use { it.readBytes() }
        } catch (_: Exception) {
            if (target.contains('.')) {
                sendResponse(out, 404, "Not Found", "text/plain", "Not Found".toByteArray())
                return
            }
            try {
                assets.open("web/index.html").use { it.readBytes() }
            } catch (_: Exception) {
                sendResponse(out, 404, "Not Found", "text/plain", "Missing web bundle".toByteArray())
                return
            }
        }
        val finalTarget = if (target.contains('.')) target else "index.html"
        sendResponse(out, 200, "OK", mimeTypeFor(finalTarget), bytes)
    }

    private fun mimeTypeFor(path: String): String = when (path.substringAfterLast('.', "").lowercase()) {
        "html" -> "text/html; charset=utf-8"
        "js", "mjs" -> "application/javascript; charset=utf-8"
        "css" -> "text/css; charset=utf-8"
        "json" -> "application/json; charset=utf-8"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "jpg", "jpeg" -> "image/jpeg"
        "webp" -> "image/webp"
        "ico" -> "image/x-icon"
        "woff2" -> "font/woff2"
        else -> "application/octet-stream"
    }

    private fun sendJson(out: OutputStream, status: Int, json: JSONObject) {
        val reason = when (status) {
            200 -> "OK"
            400 -> "Bad Request"
            404 -> "Not Found"
            502 -> "Bad Gateway"
            else -> "Internal Server Error"
        }
        sendResponse(out, status, reason, "application/json; charset=utf-8", json.toString().toByteArray(Charsets.UTF_8))
    }

    private fun sendResponse(out: OutputStream, status: Int, reason: String, mime: String, body: ByteArray) {
        val head = buildString {
            append("HTTP/1.1 $status $reason\r\n")
            append("Content-Type: $mime\r\n")
            append("Content-Length: ${body.size}\r\n")
            append("Access-Control-Allow-Origin: *\r\n")
            append("Access-Control-Allow-Headers: Content-Type, Range\r\n")
            append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n")
            append("Connection: close\r\n\r\n")
        }
        out.write(head.toByteArray(Charsets.ISO_8859_1))
        if (body.isNotEmpty()) out.write(body)
        out.flush()
    }

    private fun parseQuery(qs: String): Map<String, String> {
        if (qs.isBlank()) return emptyMap()
        val map = LinkedHashMap<String, String>()
        for (pair in qs.split('&')) {
            val eq = pair.indexOf('=')
            if (eq > 0) {
                map[decodePath(pair.substring(0, eq))] = decodePath(pair.substring(eq + 1))
            }
        }
        return map
    }

    private fun decodePath(s: String): String = try {
        URLDecoder.decode(s, "UTF-8")
    } catch (_: Exception) {
        s
    }

    private fun readLineAscii(input: BufferedInputStream): String? {
        val buf = ByteArrayOutputStream()
        var b = input.read()
        if (b == -1) return null
        while (b != -1 && b != '\n'.code) {
            if (b != '\r'.code) buf.write(b)
            b = input.read()
        }
        return String(buf.toByteArray(), Charsets.ISO_8859_1)
    }

    private fun readExactBytes(input: BufferedInputStream, len: Int): ByteArray {
        val out = ByteArray(len)
        var read = 0
        while (read < len) {
            val n = input.read(out, read, len - read)
            if (n <= 0) break
            read += n
        }
        return out
    }
}
