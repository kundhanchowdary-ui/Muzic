package com.music.spotui.data.api

import app.myspoti.api.Track
import app.myspoti.host.android.MyspotiRuntime
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/**
 * Import/Export helper supporting Exportify.net CSV playlists (plus M3U & JSON export).
 */
object PlaylistPortability {
    enum class ExportFormat(val label: String, val extension: String, val mimeType: String) {
        CSV("CSV (Exportify)", "csv", "text/csv"),
        M3U("M3U", "m3u", "audio/x-mpegurl"),
        JSON("JSON", "json", "application/json"),
    }

    data class CsvTrackRow(
        val trackUri: String,
        val trackName: String,
        val albumName: String,
        val artistNames: String,
        val durationMs: Long = 0L,
    )

    data class ImportResult(
        val playlistName: String,
        val playlistUri: String,
        val totalRows: Int,
        val importedCount: Int,
        val skippedCount: Int,
    )

    /**
     * Parses an Exportify CSV file (RFC-4180 compliant: supports UTF-8 BOM, quoted fields,
     * escaped double quotes, embedded commas, and semicolon-separated multi-artist fields).
     */
    fun parseExportifyCsv(rawContent: String): List<CsvTrackRow> {
        val content = rawContent.removePrefix("\uFEFF")
        val records = parseCsvRecords(content).filter { row -> row.any { it.isNotBlank() } }
        if (records.size < 2) return emptyList()

        val header = records.first().map { it.trim().lowercase() }
        fun colIndex(vararg names: String): Int {
            for (n in names) {
                val idx = header.indexOf(n)
                if (idx >= 0) return idx
            }
            return -1
        }

        val uriIdx = colIndex("track uri", "spotify uri", "uri")
        val nameIdx = colIndex("track name", "title", "name")
        val albumIdx = colIndex("album name", "album")
        val artistIdx = colIndex("artist name(s)", "artist names", "artist name", "artists", "artist")
        val durationIdx = colIndex("duration (ms)", "duration ms", "duration")

        fun List<String>.field(index: Int): String = if (index in indices) this[index].trim() else ""

        return records.drop(1).mapNotNull { row ->
            val uri = row.field(uriIdx)
            val name = row.field(nameIdx)
            val album = row.field(albumIdx)
            val artists = row.field(artistIdx)
            val duration = row.field(durationIdx).toLongOrNull() ?: 0L
            if (uri.isBlank() && name.isBlank()) null
            else CsvTrackRow(
                trackUri = uri,
                trackName = name,
                albumName = album,
                artistNames = artists,
                durationMs = duration,
            )
        }
    }

    /** Full RFC-4180 CSV record tokenizer. */
    private fun parseCsvRecords(input: String): List<List<String>> {
        val rows = ArrayList<List<String>>()
        var currentRow = ArrayList<String>()
        val field = StringBuilder()
        var inQuotes = false
        var i = 0
        val len = input.length

        while (i < len) {
            val ch = input[i]
            if (inQuotes) {
                if (ch == '"') {
                    if (i + 1 < len && input[i + 1] == '"') {
                        field.append('"')
                        i++
                    } else {
                        inQuotes = false
                    }
                } else {
                    field.append(ch)
                }
            } else {
                when (ch) {
                    '"' -> inQuotes = true
                    ',' -> {
                        currentRow.add(field.toString())
                        field.clear()
                    }
                    '\r' -> {
                        currentRow.add(field.toString())
                        field.clear()
                        rows.add(currentRow)
                        currentRow = ArrayList()
                        if (i + 1 < len && input[i + 1] == '\n') i++
                    }
                    '\n' -> {
                        currentRow.add(field.toString())
                        field.clear()
                        rows.add(currentRow)
                        currentRow = ArrayList()
                    }
                    else -> field.append(ch)
                }
            }
            i++
        }
        if (field.isNotEmpty() || currentRow.isNotEmpty()) {
            currentRow.add(field.toString())
            rows.add(currentRow)
        }
        return rows
    }

    /** Creates a Spotify playlist from parsed Exportify CSV rows and adds resolved tracks in batches of 50. */
    suspend fun importCsvAsPlaylist(
        playlistName: String,
        rows: List<CsvTrackRow>,
        onProgress: (done: Int, total: Int) -> Unit = { _, _ -> },
    ): ImportResult = withContext(Dispatchers.IO) {
        val api = MyspotiRuntime.api
        val total = rows.size
        val uris = ArrayList<String>(total)
        var skipped = 0

        rows.forEachIndexed { idx, row ->
            val resolved = if (row.trackUri.startsWith("spotify:track:")) {
                row.trackUri
            } else if (row.trackName.isNotBlank()) {
                val artistsClean = row.artistNames.replace(';', ' ').trim()
                val query = listOf(row.trackName, artistsClean).filter { it.isNotBlank() }.joinToString(" ")
                runCatching { api.search.tracks(query, offset = 0, limit = 1).items.firstOrNull()?.uri }.getOrNull()
            } else {
                null
            }
            if (resolved != null) uris.add(resolved) else skipped++
            onProgress(idx + 1, total)
        }

        val cleanName = playlistName.trim().ifBlank { "Imported Playlist" }
        val newPlaylistUri = api.playlists.create(cleanName)
        uris.chunked(50).forEach { batch ->
            api.playlists.addTracks(newPlaylistUri, batch)
        }
        EditablePlaylists.cachedList = null
        ImportResult(
            playlistName = cleanName,
            playlistUri = newPlaylistUri,
            totalRows = total,
            importedCount = uris.size,
            skippedCount = skipped,
        )
    }

    /** Loads all tracks for a Spotify playlist id (or `Api.LIKED_SONGS_ID`) and formats them. */
    suspend fun exportPlaylist(
        playlistId: String,
        playlistName: String,
        format: ExportFormat,
    ): String = withContext(Dispatchers.IO) {
        val api = MyspotiRuntime.api
        val tracks = ArrayList<Track>()
        var offset = 0
        if (playlistId == Api.LIKED_SONGS_ID) {
            while (true) {
                val page = api.library.likedTracks(offset = offset, limit = 50)
                tracks.addAll(page.items.map { it.track })
                offset = page.nextOffset ?: break
                if (tracks.size >= 5000) break
            }
        } else {
            val uri = "spotify:playlist:$playlistId"
            while (true) {
                val page = api.playlists.tracks(uri, offset = offset, limit = 100)
                tracks.addAll(page.items)
                offset = page.nextOffset ?: break
                if (tracks.size >= 5000) break
            }
        }

        when (format) {
            ExportFormat.CSV -> formatAsExportifyCsv(tracks)
            ExportFormat.M3U -> formatAsM3u(playlistName, tracks)
            ExportFormat.JSON -> formatAsJson(playlistName, tracks)
        }
    }

    private fun csvEscape(value: String): String {
        val needsQuote = value.contains(',') || value.contains('"') || value.contains('\n') || value.contains('\r')
        return if (needsQuote) "\"${value.replace("\"", "\"\"")}\"" else value
    }

    private fun formatAsExportifyCsv(tracks: List<Track>): String = buildString {
        appendLine("Track URI,Track Name,Album Name,Artist Name(s),Duration (ms)")
        for (t in tracks) {
            val artists = t.artists.joinToString(";") { it.name }
            val album = t.album?.name.orEmpty()
            append(csvEscape(t.uri)).append(',')
            append(csvEscape(t.name)).append(',')
            append(csvEscape(album)).append(',')
            append(csvEscape(artists)).append(',')
            appendLine(t.durationMs)
        }
    }

    private fun formatAsM3u(playlistName: String, tracks: List<Track>): String = buildString {
        appendLine("#EXTM3U")
        appendLine("#PLAYLIST:$playlistName")
        for (t in tracks) {
            val secs = (t.durationMs / 1000L).coerceAtLeast(0L)
            val artists = t.artists.joinToString(", ") { it.name }
            val id = t.uri.substringAfterLast(':')
            appendLine("#EXTINF:$secs,$artists - ${t.name}")
            appendLine("https://open.spotify.com/track/$id")
        }
    }

    private fun formatAsJson(playlistName: String, tracks: List<Track>): String {
        val arr = JSONArray()
        for (t in tracks) {
            arr.put(
                JSONObject().apply {
                    put("uri", t.uri)
                    put("name", t.name)
                    put("artist", t.artists.joinToString("; ") { it.name })
                    put("album", t.album?.name.orEmpty())
                    put("durationMs", t.durationMs)
                },
            )
        }
        return JSONObject().apply {
            put("name", playlistName)
            put("trackCount", tracks.size)
            put("tracks", arr)
        }.toString(2)
    }
}
