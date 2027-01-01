package com.muzic.player

import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.ConcurrentHashMap
import javax.crypto.Cipher
import javax.crypto.spec.SecretKeySpec
import kotlin.math.abs

/**
 * On-device Kotlin catalog, lyrics, radio, importer & full-track audio resolver
 * matching the exact JSON shapes expected by the Muzic React frontend (src/services/api.ts).
 */
class MuzicApiService {
    data class ResolvedStream(val url: String, val mime: String)

    private val streamCache = ConcurrentHashMap<String, Pair<ResolvedStream, Long>>()
    private val desKey = SecretKeySpec("38346591".toByteArray(Charsets.UTF_8), "DES")
    private val ua = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"

    fun health(): JSONObject = JSONObject()
        .put("ok", true)
        .put("app", "Muzic")
        .put("developer", "P. Kundan Choudhary")
        .put("license", "GNU GPL v3.0")

    fun home(): JSONObject {
        val tracks = JSONArray()
        val artists = JSONArray()
        val playlists = JSONArray()
        val seenTracks = HashSet<String>()
        val seenArtists = HashSet<String>()
        val seenPlaylists = HashSet<String>()

        // 1. Live JioSaavn full-length trending tracks (Global + India)
        for (q in listOf("top hits 2027", "trending bollywood songs", "global pop hits")) {
            val hits = searchJioSaavnTracks(q, 8)
            for (i in 0 until hits.length()) {
                val t = hits.getJSONObject(i)
                val id = t.optString("videoId")
                if (id.isNotBlank() && seenTracks.add(id)) tracks.put(t)
            }
        }

        // 2. Live Deezer global charts (tracks, artists, playlists)
        try {
            val dz = JSONObject(httpGet("https://api.deezer.com/chart/0"))
            val dzTracks = dz.optJSONObject("tracks")?.optJSONArray("data")
            if (dzTracks != null) {
                for (i in 0 until dzTracks.length()) {
                    val item = dzTracks.optJSONObject(i) ?: continue
                    val id = "dz-${item.optLong("id")}"
                    val artistObj = item.optJSONObject("artist")
                    val albumObj = item.optJSONObject("album")
                    val title = item.optString("title")
                    val artist = artistObj?.optString("name").orEmpty()
                    if (title.isNotBlank() && seenTracks.add(id)) {
                        tracks.put(
                            makeTrack(
                                id = id,
                                title = title,
                                artist = artist,
                                album = albumObj?.optString("title").orEmpty(),
                                durationSec = item.optInt("duration", 0),
                                artwork = albumObj?.optString("cover_big").orEmpty(),
                                source = "deezer",
                                previewUrl = item.optString("preview"),
                            ),
                        )
                    }
                    if (artist.isNotBlank() && seenArtists.add(artist.lowercase())) {
                        artists.put(
                            JSONObject()
                                .put("id", "dz-ar-${artistObj?.optLong("id")}")
                                .put("name", artist)
                                .put("artwork", artistObj?.optString("picture_big").orEmpty())
                                .put("subscribers", "Trending artist"),
                        )
                    }
                }
            }
            val dzArtists = dz.optJSONObject("artists")?.optJSONArray("data")
            if (dzArtists != null) {
                for (i in 0 until dzArtists.length()) {
                    val a = dzArtists.optJSONObject(i) ?: continue
                    val name = a.optString("name")
                    if (name.isNotBlank() && seenArtists.add(name.lowercase())) {
                        artists.put(
                            JSONObject()
                                .put("id", "dz-ar-${a.optLong("id")}")
                                .put("name", name)
                                .put("artwork", a.optString("picture_big").orEmpty())
                                .put("subscribers", "Top Chart Artist"),
                        )
                    }
                }
            }
            val dzPls = dz.optJSONObject("playlists")?.optJSONArray("data")
            if (dzPls != null) {
                for (i in 0 until minOf(dzPls.length(), 6)) {
                    val p = dzPls.optJSONObject(i) ?: continue
                    val pid = "dzpl:${p.optLong("id")}"
                    if (seenPlaylists.add(pid)) {
                        playlists.put(
                            JSONObject()
                                .put("id", pid)
                                .put("title", p.optString("title"))
                                .put("subtitle", "${p.optInt("nb_tracks", 0)} tracks • Chart Playlist")
                                .put("artwork", p.optString("picture_big").orEmpty())
                                .put("kind", "playlist"),
                        )
                    }
                }
            }
        } catch (_: Exception) {
        }

        // 3. Real Apple Music Global & India Top Albums RSS
        for (region in listOf("us", "in")) {
            try {
                val rss = JSONObject(httpGet("https://rss.applemarketingtools.com/api/v2/$region/music/most-played/6/albums.json"))
                val results = rss.optJSONObject("feed")?.optJSONArray("results") ?: continue
                for (i in 0 until results.length()) {
                    val a = results.optJSONObject(i) ?: continue
                    val name = a.optString("name")
                    val artistName = a.optString("artistName")
                    if (name.isBlank() || artistName.isBlank()) continue
                    val pid = "amalbum:${enc("$name $artistName")}"
                    if (seenPlaylists.add(pid)) {
                        playlists.put(
                            JSONObject()
                                .put("id", pid)
                                .put("title", name)
                                .put("subtitle", "$artistName • Top Album")
                                .put("artwork", a.optString("artworkUrl100").replace("100x100bb", "400x400bb"))
                                .put("kind", "album"),
                        )
                    }
                }
            } catch (_: Exception) {
            }
        }

        return JSONObject()
            .put("tracks", tracks)
            .put("artists", artists)
            .put("playlists", playlists)
            .put("source", "Muzic Mobile Direct (JioSaavn + Deezer + Apple Charts)")
    }

    fun personalizedFeed(body: JSONObject): JSONObject {
        val queries = ArrayList<String>()
        val langs = body.optJSONArray("languages") ?: JSONArray()
        val genres = body.optJSONArray("genres") ?: JSONArray()
        val artists = body.optJSONArray("artists") ?: JSONArray()
        for (i in 0 until minOf(artists.length(), 4)) queries.add(artists.optString(i))
        for (i in 0 until minOf(genres.length(), 3)) {
            val lang = if (langs.length() > 0) langs.optString(i % langs.length()) else ""
            queries.add("$lang ${genres.optString(i)} songs".trim())
        }
        if (queries.isEmpty()) queries.addAll(listOf("global pop hits", "trending songs"))

        val tracks = JSONArray()
        val seen = HashSet<String>()
        for (q in queries) {
            val hits = searchJioSaavnTracks(q, 6)
            for (i in 0 until hits.length()) {
                val t = hits.getJSONObject(i)
                val id = t.optString("videoId")
                if (id.isNotBlank() && seen.add(id)) tracks.put(t)
            }
        }
        return JSONObject().put("tracks", tracks)
    }

    fun search(q: String): JSONObject {
        val tracks = JSONArray()
        val artists = JSONArray()
        val playlists = JSONArray()
        if (q.isBlank()) {
            return JSONObject().put("tracks", tracks).put("artists", artists).put("playlists", playlists)
        }
        val seenT = HashSet<String>()
        val seenA = HashSet<String>()

        val saavnTracks = searchJioSaavnTracks(q, 18)
        for (i in 0 until saavnTracks.length()) {
            val t = saavnTracks.getJSONObject(i)
            val id = t.optString("videoId")
            if (seenT.add(id)) tracks.put(t)
            val ar = t.optString("artist").split(",", "&").firstOrNull()?.trim().orEmpty()
            if (ar.isNotBlank() && seenA.add(ar.lowercase()) && artists.length() < 10) {
                artists.put(
                    JSONObject()
                        .put("id", "ar-${enc(ar)}")
                        .put("name", ar)
                        .put("artwork", t.optString("artwork"))
                        .put("subscribers", "Artist"),
                )
            }
        }

        // Also enrich with Deezer playlists & tracks
        try {
            val dz = JSONObject(httpGet("https://api.deezer.com/search/playlist?q=${enc(q)}&limit=6"))
            val data = dz.optJSONArray("data")
            if (data != null) {
                for (i in 0 until data.length()) {
                    val p = data.optJSONObject(i) ?: continue
                    playlists.put(
                        JSONObject()
                            .put("id", "dzpl:${p.optLong("id")}")
                            .put("title", p.optString("title"))
                            .put("subtitle", "${p.optInt("nb_tracks", 0)} tracks • Playlist")
                            .put("artwork", p.optString("picture_big").orEmpty())
                            .put("kind", "playlist"),
                    )
                }
            }
        } catch (_: Exception) {
        }

        return JSONObject().put("tracks", tracks).put("artists", artists).put("playlists", playlists)
    }

    fun collection(id: String): JSONObject {
        if (id.startsWith("dzpl:")) {
            val pid = id.removePrefix("dzpl:")
            val pl = JSONObject(httpGet("https://api.deezer.com/playlist/$pid"))
            val arr = pl.optJSONObject("tracks")?.optJSONArray("data") ?: JSONArray()
            val tracks = JSONArray()
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                tracks.put(
                    makeTrack(
                        id = "dz-${item.optLong("id")}",
                        title = item.optString("title"),
                        artist = item.optJSONObject("artist")?.optString("name").orEmpty(),
                        album = item.optJSONObject("album")?.optString("title").orEmpty(),
                        durationSec = item.optInt("duration", 0),
                        artwork = item.optJSONObject("album")?.optString("cover_big").orEmpty(),
                        source = "deezer",
                        previewUrl = item.optString("preview"),
                    ),
                )
            }
            return JSONObject()
                .put("title", pl.optString("title", "Playlist"))
                .put("subtitle", "${tracks.length()} tracks")
                .put("artwork", pl.optString("picture_big"))
                .put("tracks", tracks)
        }
        val query = if (id.startsWith("amalbum:")) java.net.URLDecoder.decode(id.removePrefix("amalbum:"), "UTF-8") else id
        val tracks = searchJioSaavnTracks(query, 15)
        val firstArt = if (tracks.length() > 0) tracks.getJSONObject(0).optString("artwork") else ""
        return JSONObject()
            .put("title", query)
            .put("subtitle", "${tracks.length()} tracks")
            .put("artwork", firstArt)
            .put("tracks", tracks)
    }

    fun related(title: String, artist: String): JSONObject {
        val cleanArtist = artist.split(",", "&", "feat.", "ft.").firstOrNull()?.trim().orEmpty()
        val artistTracks = if (cleanArtist.isNotBlank()) searchJioSaavnTracks("$cleanArtist songs", 10) else JSONArray()
        val similar = searchJioSaavnTracks("$cleanArtist $title", 12)
        val artists = JSONArray()
        val seen = HashSet<String>()
        for (i in 0 until similar.length()) {
            val t = similar.getJSONObject(i)
            val ar = t.optString("artist").split(",", "&").firstOrNull()?.trim().orEmpty()
            if (ar.isNotBlank() && seen.add(ar.lowercase()) && artists.length() < 8) {
                artists.put(
                    JSONObject()
                        .put("id", "ar-${enc(ar)}")
                        .put("name", ar)
                        .put("artwork", t.optString("artwork"))
                        .put("subscribers", "Related artist"),
                )
            }
        }
        return JSONObject()
            .put("tracks", similar)
            .put("artistTracks", artistTracks)
            .put("artists", artists)
    }

    fun lyrics(title: String, artist: String, durationSec: Int): JSONObject {
        val cleanTitle = title.replace(Regex("\\(.*?\\)|\\[.*?\\]|- .*?(remaster|official|audio|video).*", RegexOption.IGNORE_CASE), "").trim()
        val cleanArtist = artist.split(",", "&", "feat.").firstOrNull()?.trim().orEmpty()
        val url = buildString {
            append("https://lrclib.net/api/get?track_name=")
            append(enc(cleanTitle.ifBlank { title }))
            append("&artist_name=")
            append(enc(cleanArtist.ifBlank { artist }))
            if (durationSec > 0) append("&duration=$durationSec")
        }
        try {
            val data = JSONObject(httpGet(url))
            val synced = data.optString("syncedLyrics")
            val plain = data.optString("plainLyrics")
            if (synced.isNotBlank()) {
                return JSONObject()
                    .put("source", "LRCLIB (Synced)")
                    .put("synced", true)
                    .put("lines", parseLrc(synced))
                    .put("plain", plain.ifBlank { synced })
            }
            if (plain.isNotBlank()) {
                return JSONObject()
                    .put("source", "LRCLIB (Plain)")
                    .put("synced", false)
                    .put("lines", JSONArray())
                    .put("plain", plain)
            }
        } catch (_: Exception) {
        }
        try {
            val hits = JSONArray(httpGet("https://lrclib.net/api/search?q=${enc("$cleanArtist $cleanTitle")}"))
            if (hits.length() > 0) {
                val hit = hits.getJSONObject(0)
                val synced = hit.optString("syncedLyrics")
                val plain = hit.optString("plainLyrics")
                if (synced.isNotBlank()) {
                    return JSONObject()
                        .put("source", "LRCLIB (Synced)")
                        .put("synced", true)
                        .put("lines", parseLrc(synced))
                        .put("plain", plain.ifBlank { synced })
                }
                if (plain.isNotBlank()) {
                    return JSONObject()
                        .put("source", "LRCLIB (Plain)")
                        .put("synced", false)
                        .put("lines", JSONArray())
                        .put("plain", plain)
                }
            }
        } catch (_: Exception) {
        }
        return JSONObject()
            .put("source", "None")
            .put("synced", false)
            .put("lines", JSONArray())
            .put("plain", "Lyrics not available for this track yet.")
    }

    fun radio(q: String, tag: String): JSONObject {
        val url = when {
            q.isNotBlank() -> "https://de1.api.radio-browser.info/json/stations/byname/${enc(q.trim())}?limit=24&hidebroken=true&order=votes&reverse=true"
            tag.isNotBlank() -> "https://de1.api.radio-browser.info/json/stations/bytag/${enc(tag.trim())}?limit=24&hidebroken=true&order=votes&reverse=true"
            else -> "https://de1.api.radio-browser.info/json/stations/topvote/24?hidebroken=true"
        }
        val rows = JSONArray(httpGet(url))
        val stations = JSONArray()
        for (i in 0 until rows.length()) {
            val r = rows.optJSONObject(i) ?: continue
            val resolved = r.optString("url_resolved")
            if (!resolved.startsWith("http")) continue
            stations.put(
                JSONObject()
                    .put("stationuuid", r.optString("stationuuid", r.optString("name")))
                    .put("name", r.optString("name", "Live Radio"))
                    .put("url", resolved)
                    .put("favicon", r.optString("favicon"))
                    .put("country", r.optString("country", "Global"))
                    .put("language", r.optString("language"))
                    .put("tags", r.optString("tags"))
                    .put("bitrate", r.optInt("bitrate", 128)),
            )
        }
        return JSONObject().put("stations", stations)
    }

    fun importCsv(csv: String, name: String): JSONObject {
        val lines = csv.lines().map { it.trim() }.filter { it.isNotEmpty() }
        if (lines.size < 2) throw IllegalArgumentException("CSV must contain a header row and at least one track.")
        val header = lines[0].split(',').map { it.trim('"', ' ').lowercase() }
        val titleIdx = header.indexOfFirst { it.contains("track name") || it == "title" }.takeIf { it >= 0 } ?: 0
        val artistIdx = header.indexOfFirst { it.contains("artist") }.takeIf { it >= 0 } ?: 1
        val tracks = JSONArray()
        val artists = HashSet<String>()
        for (row in lines.drop(1).take(40)) {
            val cols = parseCsvRow(row)
            val t = cols.getOrNull(titleIdx)?.trim('"', ' ').orEmpty()
            val a = cols.getOrNull(artistIdx)?.trim('"', ' ').orEmpty()
            if (t.isBlank()) continue
            artists.add(a)
            val hits = searchJioSaavnTracks("$a $t", 1)
            if (hits.length() > 0) {
                tracks.put(hits.getJSONObject(0))
            } else {
                tracks.put(makeTrack("csv-${t.hashCode()}", t, a.ifBlank { "Artist" }, "", 0, "", "spotify-import", ""))
            }
        }
        return JSONObject()
            .put("service", "csv")
            .put("title", name)
            .put("subtitle", "${tracks.length()} tracks imported")
            .put("tracks", tracks)
            .put("detectedGenres", JSONArray())
            .put("detectedLanguages", JSONArray())
            .put("detectedArtists", JSONArray(artists.take(12)))
    }

    fun importUrl(rawUrl: String): JSONObject {
        val url = rawUrl.trim()
        val dzPl = Regex("deezer\\.com(?:/[a-z]{2})?/playlist/(\\d+)").find(url)
        if (dzPl != null) {
            val col = collection("dzpl:${dzPl.groupValues[1]}")
            return JSONObject()
                .put("service", "deezer")
                .put("title", col.optString("title"))
                .put("subtitle", col.optString("subtitle"))
                .put("artwork", col.optString("artwork"))
                .put("tracks", col.optJSONArray("tracks") ?: JSONArray())
                .put("detectedGenres", JSONArray())
                .put("detectedLanguages", JSONArray())
                .put("detectedArtists", JSONArray())
        }
        val spMatch = Regex("open\\.spotify\\.com/(?:intl-[a-z-]+/)?(playlist|album|track)/([A-Za-z0-9]{22})").find(url)
        if (spMatch != null) {
            val html = httpGet("https://open.spotify.com/embed/${spMatch.groupValues[1]}/${spMatch.groupValues[2]}")
            val nextData = Regex("<script id=\"__NEXT_DATA__\"[^>]*>(.*?)</script>", RegexOption.DOT_MATCHES_ALL).find(html)?.groupValues?.getOrNull(1)
                ?: throw IllegalStateException("Could not read public Spotify embed data.")
            val entity = JSONObject(nextData).getJSONObject("props").getJSONObject("pageProps").getJSONObject("state").getJSONObject("data").getJSONObject("entity")
            val title = entity.optString("title", "Spotify Import")
            val trackList = entity.optJSONArray("trackList") ?: JSONArray()
            val tracks = JSONArray()
            val artists = HashSet<String>()
            for (i in 0 until minOf(trackList.length(), 25)) {
                val item = trackList.optJSONObject(i) ?: continue
                val t = item.optString("title")
                val a = item.optString("subtitle")
                if (t.isBlank()) continue
                artists.add(a)
                val hits = searchJioSaavnTracks("$a $t", 1)
                if (hits.length() > 0) {
                    tracks.put(hits.getJSONObject(0))
                } else {
                    tracks.put(makeTrack("sp-$i-${t.hashCode()}", t, a, "", item.optInt("duration", 0) / 1000, "", "spotify-import", ""))
                }
            }
            return JSONObject()
                .put("service", "spotify")
                .put("title", title)
                .put("subtitle", "${tracks.length()} tracks imported from Spotify")
                .put("tracks", tracks)
                .put("detectedGenres", JSONArray())
                .put("detectedLanguages", JSONArray())
                .put("detectedArtists", JSONArray(artists.take(12)))
        }
        throw IllegalArgumentException("Paste a public Spotify or Deezer playlist/album/track link, or upload an Exportify CSV.")
    }

    fun probeAddon(rawUrl: String): JSONObject {
        val u = URL(rawUrl.trim())
        if (u.protocol != "https:") throw IllegalArgumentException("Audio add-on URLs must use HTTPS.")
        val h = u.host.lowercase()
        if (h == "localhost" || h == "127.0.0.1" || h.startsWith("10.") || h.startsWith("192.168.")) {
            throw IllegalArgumentException("Private network add-on targets are blocked.")
        }
        val manifestUrl = if (u.path.endsWith(".json")) rawUrl.trim() else "${rawUrl.trimEnd('/')}/manifest.json"
        val json = JSONObject(httpGet(manifestUrl))
        return JSONObject()
            .put("name", json.optString("name", u.host))
            .put("description", json.optString("description"))
            .put("url", manifestUrl)
    }

    fun resolveAudioStream(videoId: String, title: String?, artist: String?, durationSec: Int): ResolvedStream? {
        streamCache[videoId]?.let { (stream, expires) ->
            if (System.currentTimeMillis() < expires) return stream
            streamCache.remove(videoId)
        }

        // 1. Direct JioSaavn ID ("js-<id>") -> instant 320kbps MP4/M4A full song!
        if (videoId.startsWith("js-")) {
            val saavnId = videoId.removePrefix("js-")
            resolveJioSaavnById(saavnId)?.let {
                streamCache[videoId] = it to (System.currentTimeMillis() + 20 * 60_000L)
                return it
            }
        }

        // 2. Deezer ID ("dz-<id>") -> match FULL song on JioSaavn, preview fallback
        if (videoId.startsWith("dz-")) {
            try {
                val dz = JSONObject(httpGet("https://api.deezer.com/track/${enc(videoId.removePrefix("dz-"))}"))
                val t = dz.optString("title")
                val a = dz.optJSONObject("artist")?.optString("name").orEmpty()
                val d = dz.optInt("duration", durationSec)
                findJioSaavnStreamByQuery(t, a, d)?.let {
                    streamCache[videoId] = it to (System.currentTimeMillis() + 20 * 60_000L)
                    return it
                }
                val preview = dz.optString("preview")
                if (preview.startsWith("http")) return ResolvedStream(preview, "audio/mpeg")
            } catch (_: Exception) {
            }
        }

        // 3. Fallback search on JioSaavn by title + artist -> full 320kbps song!
        if (!title.isNullOrBlank()) {
            findJioSaavnStreamByQuery(title, artist.orEmpty(), durationSec)?.let {
                streamCache[videoId] = it to (System.currentTimeMillis() + 20 * 60_000L)
                return it
            }
        }

        return null
    }

    private fun searchJioSaavnTracks(query: String, limit: Int): JSONArray {
        val out = JSONArray()
        try {
            val url = "https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&ctx=android&api_version=4&n=$limit&p=1&q=${enc(query)}"
            val results = JSONObject(httpGet(url)).optJSONArray("results") ?: return out
            for (i in 0 until results.length()) {
                val r = results.optJSONObject(i) ?: continue
                val sid = r.optString("id")
                val title = htmlUnescape(r.optString("title"))
                if (sid.isBlank() || title.isBlank()) continue
                val more = r.optJSONObject("more_info")
                val artistMap = more?.optJSONObject("artistMap")
                val primaries = artistMap?.optJSONArray("primary_artists")
                val artistName = buildString {
                    if (primaries != null && primaries.length() > 0) {
                        for (j in 0 until minOf(primaries.length(), 2)) {
                            if (j > 0) append(", ")
                            append(htmlUnescape(primaries.optJSONObject(j)?.optString("name").orEmpty()))
                        }
                    }
                }.ifBlank { htmlUnescape(r.optString("subtitle").substringBefore("-").trim()).ifBlank { "Artist" } }
                val art = r.optString("image").replace("150x150", "500x500").replace("50x50", "500x500").replace("http://", "https://")
                out.put(
                    makeTrack(
                        id = "js-$sid",
                        title = title,
                        artist = artistName,
                        album = htmlUnescape(more?.optString("album").orEmpty()),
                        durationSec = more?.optString("duration")?.toIntOrNull() ?: 0,
                        artwork = art,
                        source = "youtube",
                        previewUrl = "",
                    ),
                )
            }
        } catch (_: Exception) {
        }
        return out
    }

    private fun findJioSaavnStreamByQuery(title: String, artist: String, durationSec: Int): ResolvedStream? {
        try {
            val cleanTitle = cleanName(title)
            val primaryArtist = cleanName(artist.split(",", "&", "feat.").firstOrNull().orEmpty())
            val q = "$cleanTitle $primaryArtist".trim()
            if (q.isBlank()) return null
            val url = "https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&ctx=android&api_version=4&n=8&p=1&q=${enc(q)}"
            val results = JSONObject(httpGet(url)).optJSONArray("results") ?: return null
            var chosenId: String? = null
            for (i in 0 until results.length()) {
                val r = results.optJSONObject(i) ?: continue
                val rt = cleanName(r.optString("title"))
                val dur = r.optJSONObject("more_info")?.optString("duration")?.toIntOrNull() ?: 0
                if (rt.isNotBlank() && (rt == cleanTitle || rt.contains(cleanTitle) || cleanTitle.contains(rt))) {
                    if (durationSec == 0 || dur == 0 || abs(dur - durationSec) <= 10) {
                        chosenId = r.optString("id")
                        break
                    }
                }
            }
            if (chosenId.isNullOrBlank() && results.length() > 0) chosenId = results.optJSONObject(0)?.optString("id")
            if (chosenId.isNullOrBlank()) return null
            return resolveJioSaavnById(chosenId)
        } catch (_: Exception) {
            return null
        }
    }

    private fun resolveJioSaavnById(saavnId: String): ResolvedStream? {
        try {
            val detUrl = "https://www.jiosaavn.com/api.php?__call=song.getDetails&_format=json&_marker=0&ctx=android&api_version=4&pids=${enc(saavnId)}"
            val det = JSONObject(httpGet(detUrl))
            val encUrl = det.optJSONObject(saavnId)?.optJSONObject("more_info")?.optString("encrypted_media_url")
                ?: det.optJSONArray("songs")?.optJSONObject(0)?.optJSONObject("more_info")?.optString("encrypted_media_url")
                ?: return null
            if (encUrl.isBlank()) return null
            val raw = decryptSaavnUrl(encUrl).replaceFirst("http://", "https://")
            val hd = raw.replace(Regex("_(48|96|160|320)\\.mp4$", RegexOption.IGNORE_CASE), "_320.mp4")
            for (candidate in listOf(hd, raw)) {
                if (candidate.startsWith("https://") && probeRange(candidate)) {
                    return ResolvedStream(candidate, "audio/mp4")
                }
            }
        } catch (_: Exception) {
        }
        return null
    }

    private fun decryptSaavnUrl(encryptedBase64: String): String {
        val bytes = Base64.decode(encryptedBase64, Base64.DEFAULT)
        val cipher = Cipher.getInstance("DES/ECB/PKCS5Padding")
        cipher.init(Cipher.DECRYPT_MODE, desKey)
        return String(cipher.doFinal(bytes), Charsets.UTF_8)
    }

    private fun probeRange(url: String): Boolean = try {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 4500
            readTimeout = 4500
            setRequestProperty("Range", "bytes=0-511")
            setRequestProperty("User-Agent", ua)
        }
        val ok = conn.responseCode in listOf(200, 206)
        conn.disconnect()
        ok
    } catch (_: Exception) {
        false
    }

    private fun makeTrack(
        id: String,
        title: String,
        artist: String,
        album: String,
        durationSec: Int,
        artwork: String,
        source: String,
        previewUrl: String,
    ): JSONObject = JSONObject()
        .put("id", id)
        .put("videoId", id)
        .put("title", title)
        .put("artist", artist)
        .put("artists", JSONArray().put(artist))
        .put("album", album)
        .put("durationSec", durationSec)
        .put("artwork", artwork)
        .put("language", detectLanguage(title, artist))
        .put("source", source)
        .put("previewUrl", previewUrl)
        .put("explicit", false)

    private fun detectLanguage(title: String, artist: String): String {
        val text = "$title $artist".lowercase()
        return when {
            Regex("[\\u0900-\\u097F]|arijit|shreya|pritam|bollywood|hindi|jubin|badshah|neha kakkar").containsMatchIn(text) -> "Hindi"
            Regex("[\\u0C00-\\u0C7F]|telugu|sid sriram|dsp|thaman").containsMatchIn(text) -> "Telugu"
            Regex("[\\u0B80-\\u0BFF]|tamil|anirudh|ar rahman|yuvan").containsMatchIn(text) -> "Tamil"
            Regex("punjabi|diljit|ap dhillon|karan aujla|sidhu").containsMatchIn(text) -> "Punjabi"
            Regex("spanish|reggaeton|bad bunny|j balvin|shakira").containsMatchIn(text) -> "Spanish"
            Regex("korean|k-pop|bts|blackpink|newjeans").containsMatchIn(text) -> "Korean"
            else -> "English"
        }
    }

    private fun parseLrc(lrc: String): JSONArray {
        val arr = JSONArray()
        val re = Regex("^\\[(\\d+):(\\d+(?:\\.\\d+)?)\\]\\s*(.*)$")
        for (row in lrc.lines()) {
            val m = re.find(row.trim()) ?: continue
            val mins = m.groupValues[1].toDoubleOrNull() ?: continue
            val secs = m.groupValues[2].toDoubleOrNull() ?: continue
            val txt = m.groupValues[3].trim()
            if (txt.isNotEmpty()) {
                arr.put(JSONObject().put("timeMs", ((mins * 60 + secs) * 1000).toLong()).put("text", txt))
            }
        }
        return arr
    }

    private fun parseCsvRow(row: String): List<String> {
        val out = ArrayList<String>()
        val cur = StringBuilder()
        var inQuotes = false
        for (ch in row) {
            when {
                ch == '"' -> inQuotes = !inQuotes
                ch == ',' && !inQuotes -> {
                    out.add(cur.toString())
                    cur.setLength(0)
                }
                else -> cur.append(ch)
            }
        }
        out.add(cur.toString())
        return out
    }

    private fun cleanName(s: String): String = htmlUnescape(s)
        .replace(Regex("\\([^)]*\\)|\\[[^\\]]*\\]"), " ")
        .replace(Regex("\\s[-–]\\s.*$"), " ")
        .lowercase()
        .replace(Regex("[^\\p{L}\\p{N}]+"), " ")
        .trim()

    private fun htmlUnescape(s: String): String = s
        .replace("&amp;", "&")
        .replace("&#039;", "'")
        .replace("&#39;", "'")
        .replace("&quot;", "\"")

    private fun enc(s: String): String = URLEncoder.encode(s, "UTF-8")

    private fun httpGet(url: String): String {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 7000
            readTimeout = 8000
            instanceFollowRedirects = true
            setRequestProperty("User-Agent", ua)
        }
        return try {
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) throw IllegalStateException("HTTP $code")
            body
        } finally {
            conn.disconnect()
        }
    }
}
