package com.muzic.player

import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLDecoder
import java.net.URLEncoder
import java.util.Calendar
import java.util.concurrent.ConcurrentHashMap
import javax.crypto.Cipher
import javax.crypto.spec.SecretKeySpec
import kotlin.math.abs

/**
 * On-device Kotlin catalog, personalization, playlist, lyrics, radio, importer and audio resolver
 * powered by JioSaavn daily charts, playlists, paginated search, Apple Music RSS and Deezer.
 */
class MuzicApiService {
    data class ResolvedStream(val url: String, val mime: String)

    private val streamCache = ConcurrentHashMap<String, Pair<ResolvedStream, Long>>()
    private val desKey = SecretKeySpec("38346591".toByteArray(Charsets.UTF_8), "DES")
    private val ua = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
    private val currentYear: Int get() = Calendar.getInstance().get(Calendar.YEAR)

    private val saavnSupportedLangs = setOf(
        "hindi", "english", "punjabi", "tamil", "telugu", "marathi", "gujarati",
        "bengali", "kannada", "bhojpuri", "malayalam", "urdu", "haryanvi", "rajasthani", "odia", "assamese",
    )

    fun health(): JSONObject = JSONObject()
        .put("ok", true)
        .put("app", "Muzic")
        .put("developer", "P. Kundan Chowdary")
        .put("license", "GNU GPL v3.0")

    fun home(languages: List<String> = emptyList()): JSONObject {
        val rawTracks = ArrayList<JSONObject>()
        val artists = JSONArray()
        val playlists = JSONArray()
        val seenTracks = HashSet<String>()
        val seenArtists = HashSet<String>()
        val seenPlaylists = HashSet<String>()

        val requestedLangs = languages.map { it.trim().lowercase() }.filter { it.isNotEmpty() }
        val activeLangs = if (requestedLangs.isNotEmpty()) requestedLangs else listOf("english", "hindi")
        val langCookie = activeLangs.filter { it in saavnSupportedLangs }.joinToString(",")

        fun pushTrack(t: JSONObject) {
            val id = t.optString("videoId")
            if (id.isNotBlank() && seenTracks.add(id)) rawTracks.add(t)
        }

        // 1. Live JioSaavn daily trending & recent hits strictly per user's selected language(s)!
        val recentYear = currentYear - 1
        for (lang in activeLangs.take(4)) {
            if (lang in saavnSupportedLangs) {
                fetchSaavnTrendingSongs(lang).forEach(::pushTrack)
                searchSaavnTracks(lang, 30, 1, lang, "").forEach(::pushTrack)
                searchSaavnTracks("$lang $recentYear", 24, 1, lang, "").forEach(::pushTrack)
                searchSaavnPlaylists("$lang top hits", 8, 1, lang).forEach { pl ->
                    val pid = pl.optString("id")
                    if (pid.isNotBlank() && seenPlaylists.add(pid)) playlists.put(pl)
                }
            } else {
                searchSaavnTracks(lang, 25, 1, "", "").forEach(::pushTrack)
                searchSaavnTracks("$lang $recentYear", 20, 1, "", "").forEach(::pushTrack)
            }
        }

        // 2. Real daily Top 50 editorial charts & new albums via JioSaavn Launch Data
        try {
            val launch = JSONObject(
                httpGet(
                    "https://www.jiosaavn.com/api.php?__call=webapi.getLaunchData&_format=json&_marker=0&ctx=web6dot0&api_version=4",
                    langCookie.ifBlank { null },
                ),
            )
            launch.optJSONArray("charts")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val c = arr.optJSONObject(i) ?: continue
                    val cid = c.optString("id")
                    val cLang = c.optString("language").lowercase()
                    if (cid.isBlank()) continue
                    if (requestedLangs.isNotEmpty() && cLang.isNotBlank() && requestedLangs.none { it == cLang }) continue
                    val pid = "jspl:$cid"
                    if (seenPlaylists.add(pid)) {
                        playlists.put(
                            JSONObject()
                                .put("id", pid)
                                .put("title", htmlUnescape(c.optString("title")))
                                .put("subtitle", "Top Chart · ${capLang(cLang)}")
                                .put("artwork", upgradeArt(c.optString("image")))
                                .put("kind", "playlist"),
                        )
                    }
                }
            }
            launch.optJSONArray("top_playlists")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val p = arr.optJSONObject(i) ?: continue
                    val lid = p.optString("id")
                    val pLang = p.optString("language").lowercase()
                    if (lid.isBlank()) continue
                    if (requestedLangs.isNotEmpty() && pLang.isNotBlank() && requestedLangs.none { it == pLang }) continue
                    val pid = "jspl:$lid"
                    if (seenPlaylists.add(pid)) {
                        playlists.put(
                            JSONObject()
                                .put("id", pid)
                                .put("title", htmlUnescape(p.optString("title")))
                                .put("subtitle", htmlUnescape(p.optString("subtitle").ifBlank { "Editorial Playlist" }))
                                .put("artwork", upgradeArt(p.optString("image")))
                                .put("kind", "playlist"),
                        )
                    }
                }
            }
            launch.optJSONArray("new_albums")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val a = arr.optJSONObject(i) ?: continue
                    val aid = a.optString("id")
                    val aLang = a.optString("language").lowercase()
                    if (aid.isBlank()) continue
                    if (requestedLangs.isNotEmpty() && aLang.isNotBlank() && requestedLangs.none { it == aLang }) continue
                    val pid = "jsalb:$aid"
                    if (seenPlaylists.add(pid)) {
                        playlists.put(
                            JSONObject()
                                .put("id", pid)
                                .put("title", htmlUnescape(a.optString("title")))
                                .put("subtitle", "New Album · ${a.optString("year").ifBlank { currentYear.toString() }}")
                                .put("artwork", upgradeArt(a.optString("image")))
                                .put("kind", "album"),
                        )
                    }
                }
            }
        } catch (_: Exception) {
        }

        // 3. Real daily Apple Music RSS Top 25 Songs & Top 12 Albums
        val appleRegions = buildList {
            if (activeLangs.any { it in setOf("hindi", "telugu", "tamil", "punjabi", "kannada", "malayalam", "marathi", "bengali") }) add("in")
            if (activeLangs.contains("english") || requestedLangs.isEmpty()) add("us")
            if (activeLangs.contains("korean")) add("kr")
            if (activeLangs.contains("spanish")) add("es")
            if (isEmpty()) add("in")
        }
        for (region in appleRegions.distinct().take(2)) {
            try {
                val rssAlbums = JSONObject(httpGet("https://rss.applemarketingtools.com/api/v2/$region/music/most-played/10/albums.json"))
                val albumRows = rssAlbums.optJSONObject("feed")?.optJSONArray("results")
                if (albumRows != null) {
                    for (i in 0 until albumRows.length()) {
                        val a = albumRows.optJSONObject(i) ?: continue
                        val name = a.optString("name")
                        val artistName = a.optString("artistName")
                        if (name.isBlank() || artistName.isBlank()) continue
                        val pid = "amalbum:${enc("$name $artistName")}"
                        if (seenPlaylists.add(pid)) {
                            playlists.put(
                                JSONObject()
                                    .put("id", pid)
                                    .put("title", name)
                                    .put("subtitle", "$artistName · Top Album (${a.optString("releaseDate").take(4)})")
                                    .put("artwork", a.optString("artworkUrl100").replace("100x100bb", "400x400bb"))
                                    .put("kind", "album"),
                            )
                        }
                    }
                }
                // Only merge US/India Apple songs into tracks if user didn't restrict strictly to a regional language
                val strictRegional = requestedLangs.isNotEmpty() && requestedLangs.none { it == "english" } && region == "us"
                if (!strictRegional) {
                    val rssSongs = JSONObject(httpGet("https://rss.applemarketingtools.com/api/v2/$region/music/most-played/15/songs.json"))
                    val songRows = rssSongs.optJSONObject("feed")?.optJSONArray("results")
                    if (songRows != null && region == "us" && (requestedLangs.isEmpty() || requestedLangs.contains("english"))) {
                        for (i in 0 until minOf(songRows.length(), 15)) {
                            val s = songRows.optJSONObject(i) ?: continue
                            val name = s.optString("name")
                            val ar = s.optString("artistName")
                            val rel = s.optString("releaseDate")
                            val yr = rel.take(4).toIntOrNull() ?: currentYear
                            val matches = searchSaavnTracks("$ar $name", 1, 1, "", "")
                            if (matches.isNotEmpty()) {
                                val first = matches[0]
                                if (first.optInt("year", 0) == 0) first.put("year", yr)
                                first.put("releaseDate", rel)
                                pushTrack(first)
                            }
                        }
                    }
                }
            } catch (_: Exception) {
            }
        }

        // 4. Deezer Global Chart fallback/enrichment when English or no language filter is set
        if (requestedLangs.isEmpty() || requestedLangs.contains("english") || rawTracks.size < 16) {
            try {
                val dz = JSONObject(httpGet("https://api.deezer.com/chart/0"))
                val dzTracks = dz.optJSONObject("tracks")?.optJSONArray("data")
                if (dzTracks != null && (requestedLangs.isEmpty() || requestedLangs.contains("english"))) {
                    for (i in 0 until dzTracks.length()) {
                        val item = dzTracks.optJSONObject(i) ?: continue
                        val artistObj = item.optJSONObject("artist")
                        val albumObj = item.optJSONObject("album")
                        val title = item.optString("title")
                        val artist = artistObj?.optString("name").orEmpty()
                        if (title.isNotBlank()) {
                            pushTrack(
                                makeTrack(
                                    id = "dz-${item.optLong("id")}",
                                    title = title,
                                    artist = artist,
                                    album = albumObj?.optString("title").orEmpty(),
                                    durationSec = item.optInt("duration", 0),
                                    artwork = albumObj?.optString("cover_big").orEmpty(),
                                    language = "English",
                                    genre = "Pop",
                                    year = currentYear,
                                    playCount = item.optLong("rank", 0),
                                    source = "deezer",
                                    previewUrl = item.optString("preview"),
                                ),
                            )
                        }
                    }
                }
                val dzPls = dz.optJSONObject("playlists")?.optJSONArray("data")
                if (dzPls != null && (requestedLangs.isEmpty() || requestedLangs.contains("english"))) {
                    for (i in 0 until minOf(dzPls.length(), 8)) {
                        val p = dzPls.optJSONObject(i) ?: continue
                        val pid = "dzpl:${p.optLong("id")}"
                        if (seenPlaylists.add(pid)) {
                            playlists.put(
                                JSONObject()
                                    .put("id", pid)
                                    .put("title", p.optString("title"))
                                    .put("subtitle", "${p.optInt("nb_tracks", 0)} tracks · Global Playlist")
                                    .put("artwork", p.optString("picture_big").orEmpty())
                                    .put("kind", "playlist"),
                            )
                        }
                    }
                }
            } catch (_: Exception) {
            }
        }

        // Build diverse artist shelf from the final language-accurate tracks
        for (t in rawTracks) {
            val ar = t.optString("artist").split(",", "&").firstOrNull()?.trim().orEmpty()
            if (ar.isNotBlank() && seenArtists.add(ar.lowercase()) && artists.length() < 24) {
                artists.put(
                    JSONObject()
                        .put("id", "ar-${enc(ar)}")
                        .put("name", ar)
                        .put("artwork", t.optString("artwork"))
                        .put("language", t.optString("language"))
                        .put("subscribers", t.optString("language")),
                )
            }
        }

        // Sort Home tracks with latest releases first + popularity!
        val sortedTracks = rawTracks.sortedWith(
            compareByDescending<JSONObject> { it.optInt("year", 0) }
                .thenByDescending { it.optLong("playCount", 0L) },
        )
        val tracksJson = JSONArray()
        sortedTracks.take(90).forEach { tracksJson.put(it) }

        return JSONObject()
            .put("tracks", tracksJson)
            .put("artists", artists)
            .put("playlists", playlists)
            .put("source", "Muzic Live Engine (${activeLangs.joinToString(", ") { capLang(it) }})")
    }

    fun personalizedFeed(body: JSONObject): JSONObject {
        val langs = jsonList(body.optJSONArray("languages")).map { it.lowercase() }
        val genres = jsonList(body.optJSONArray("genres"))
        val favArtists = jsonList(body.optJSONArray("artists"))

        val collected = ArrayList<JSONObject>()
        val playlists = JSONArray()
        val artists = JSONArray()
        val seenT = HashSet<String>()
        val seenP = HashSet<String>()
        val seenA = HashSet<String>()

        fun pushTrack(t: JSONObject) {
            val id = t.optString("videoId")
            if (id.isNotBlank() && seenT.add(id)) collected.add(t)
        }

        // 1. Live trending & top hits strictly in selected languages (24-40+ tracks per language!)
        val recentYear = currentYear - 1
        for (lang in langs.take(4)) {
            if (lang in saavnSupportedLangs) {
                fetchSaavnTrendingSongs(lang).forEach(::pushTrack)
                searchSaavnTracks(lang, 35, 1, lang, "").forEach(::pushTrack)
                searchSaavnTracks("$lang $recentYear", 25, 1, lang, "").forEach(::pushTrack)
                searchSaavnPlaylists("$lang hits", 6, 1, lang).forEach { pl ->
                    if (seenP.add(pl.optString("id"))) playlists.put(pl)
                }
            } else {
                searchSaavnTracks(lang, 25, 1, "", "").forEach(::pushTrack)
                searchSaavnTracks("$lang $recentYear", 20, 1, "", "").forEach(::pushTrack)
            }
        }

        // 2. Favorite artists strictly matched (20+ tracks per selected artist!)
        for (ar in favArtists.take(5)) {
            val strictLang = if (langs.size == 1 && langs[0] in saavnSupportedLangs) langs[0] else ""
            searchSaavnTracks(ar, 25, 1, strictLang, "").forEach(::pushTrack)
        }

        // 3. Language + Genre targeted queries using clean 1-2 word queries (no '/' breaking JioSaavn!)
        val targetLangs = if (langs.isNotEmpty()) langs.take(3) else listOf("english")
        val targetGenres = if (genres.isNotEmpty()) genres.take(4) else listOf("Pop")
        targetGenres.forEachIndexed { idx, rawGenre ->
            val lang = targetLangs[idx % targetLangs.size]
            val cleanGenre = rawGenre.split('/', '&').firstOrNull()?.trim().orEmpty().ifBlank { rawGenre }
            val strictLang = if (lang in saavnSupportedLangs) lang else ""
            val query = "$lang $cleanGenre".trim()
            val hits = searchSaavnTracks(query, 28, 1, strictLang, rawGenre)
            if (hits.size < 6) {
                searchSaavnTracks(cleanGenre, 24, 1, strictLang, rawGenre).forEach(::pushTrack)
            }
            hits.forEach(::pushTrack)
        }

        // Sort strictly newest + most popular first so "Made For You" & "Quick Picks" stay fresh!
        val sorted = collected.sortedWith(
            compareByDescending<JSONObject> { it.optInt("year", 0) }
                .thenByDescending { it.optLong("playCount", 0L) },
        )

        val tracksOut = JSONArray()
        sorted.take(100).forEach { t ->
            tracksOut.put(t)
            val ar = t.optString("artist").split(",", "&").firstOrNull()?.trim().orEmpty()
            if (ar.isNotBlank() && seenA.add(ar.lowercase()) && artists.length() < 20) {
                artists.put(
                    JSONObject()
                        .put("id", "ar-${enc(ar)}")
                        .put("name", ar)
                        .put("artwork", t.optString("artwork"))
                        .put("language", t.optString("language")),
                )
            }
        }

        return JSONObject()
            .put("tracks", tracksOut)
            .put("playlists", playlists)
            .put("artists", artists)
    }

    fun search(
        q: String,
        page: Int = 1,
        langFilter: String = "",
        genreFilter: String = "",
        latestOnly: Boolean = false,
    ): JSONObject {
        val rawTracks = ArrayList<JSONObject>()
        val artists = JSONArray()
        val playlists = JSONArray()
        if (q.isBlank()) {
            return JSONObject()
                .put("tracks", JSONArray())
                .put("artists", artists)
                .put("playlists", playlists)
                .put("hasMore", false)
                .put("page", page)
        }

        val seenT = HashSet<String>()
        val seenA = HashSet<String>()
        val seenP = HashSet<String>()
        val normLang = langFilter.trim().lowercase()

        fun pushTrack(t: JSONObject) {
            val id = t.optString("videoId")
            if (id.isBlank() || !seenT.add(id)) return
            if (normLang.isNotBlank() && t.optString("language").lowercase() != normLang) return
            rawTracks.add(t)
        }

        // Paginated JioSaavn search (n=40 per page; page 1 pulls 2 pages -> up to 60-80 songs!)
        val pages = if (page == 1) listOf(1, 2) else listOf(page + 1)
        var saavnTotal = 0
        for (p in pages) {
            val (hits, total) = searchSaavnTracksWithTotal(q, 40, p, normLang, genreFilter)
            saavnTotal = maxOf(saavnTotal, total)
            hits.forEach(::pushTrack)
        }

        // Also pull Deezer tracks on page 1 when searching international/English queries
        if (page == 1 && (normLang.isBlank() || normLang == "english")) {
            try {
                val dz = JSONObject(httpGet("https://api.deezer.com/search?q=${enc(q)}&limit=25"))
                val data = dz.optJSONArray("data")
                if (data != null) {
                    for (i in 0 until data.length()) {
                        val item = data.optJSONObject(i) ?: continue
                        val t = makeTrack(
                            id = "dz-${item.optLong("id")}",
                            title = item.optString("title"),
                            artist = item.optJSONObject("artist")?.optString("name").orEmpty(),
                            album = item.optJSONObject("album")?.optString("title").orEmpty(),
                            durationSec = item.optInt("duration", 0),
                            artwork = item.optJSONObject("album")?.optString("cover_big").orEmpty(),
                            language = normLang.ifBlank { detectLanguage(item.optString("title"), item.optJSONObject("artist")?.optString("name").orEmpty()) },
                            genre = genreFilter,
                            year = 0,
                            playCount = item.optLong("rank", 0),
                            source = "deezer",
                            previewUrl = item.optString("preview"),
                        )
                        if (normLang.isBlank() || t.optString("language").lowercase() == normLang) {
                            pushTrack(t)
                        }
                    }
                }
            } catch (_: Exception) {
            }
        }

        // Full playlists from BOTH JioSaavn & Deezer (up to 30+ real playlists!)
        if (page == 1) {
            searchSaavnPlaylists(q, 18, 1, normLang).forEach { pl ->
                if (seenP.add(pl.optString("id"))) playlists.put(pl)
            }
            if (normLang.isBlank() || normLang == "english") {
                try {
                    val dzPl = JSONObject(httpGet("https://api.deezer.com/search/playlist?q=${enc(q)}&limit=14"))
                    dzPl.optJSONArray("data")?.let { arr ->
                        for (i in 0 until arr.length()) {
                            val p = arr.optJSONObject(i) ?: continue
                            val pid = "dzpl:${p.optLong("id")}"
                            if (seenP.add(pid)) {
                                playlists.put(
                                    JSONObject()
                                        .put("id", pid)
                                        .put("title", p.optString("title"))
                                        .put("subtitle", "${p.optInt("nb_tracks", 0)} tracks · Playlist")
                                        .put("artwork", p.optString("picture_big").orEmpty())
                                        .put("kind", "playlist"),
                                )
                            }
                        }
                    }
                } catch (_: Exception) {
                }
            }
        }

        // Keep strict recent releases when >= 6 exist; otherwise fall back to all results sorted newest-first so cards never return empty
        val filteredPool = if (latestOnly) {
            val recent = rawTracks.filter { val yr = it.optInt("year", 0); yr == 0 || yr >= currentYear - 4 }
            if (recent.size >= 6) recent else rawTracks
        } else {
            rawTracks
        }

        // Sort: when latestOnly or browsing genre/mood, sort newest releases + popularity first!
        val ordered = if (latestOnly || genreFilter.isNotBlank()) {
            filteredPool.sortedWith(
                compareByDescending<JSONObject> { it.optInt("year", 0) }
                    .thenByDescending { it.optLong("playCount", 0L) },
            )
        } else {
            filteredPool
        }

        val tracksOut = JSONArray()
        for (t in ordered) {
            tracksOut.put(t)
            val ar = t.optString("artist").split(",", "&").firstOrNull()?.trim().orEmpty()
            if (ar.isNotBlank() && seenA.add(ar.lowercase()) && artists.length() < 18) {
                artists.put(
                    JSONObject()
                        .put("id", "ar-${enc(ar)}")
                        .put("name", ar)
                        .put("artwork", t.optString("artwork"))
                        .put("language", t.optString("language"))
                        .put("subscribers", t.optString("language")),
                )
            }
        }

        val hasMore = saavnTotal > (if (page == 1) 80 else (page + 1) * 40)
        return JSONObject()
            .put("tracks", tracksOut)
            .put("artists", artists)
            .put("playlists", playlists)
            .put("hasMore", hasMore)
            .put("page", page)
    }

    fun collection(id: String): JSONObject {
        if (id.startsWith("jspl:")) {
            val lid = id.removePrefix("jspl:")
            val pl = JSONObject(httpGet("https://www.jiosaavn.com/api.php?__call=playlist.getDetails&_format=json&_marker=0&ctx=web6dot0&api_version=4&listid=${enc(lid)}&n=100&p=1"))
            val arr = pl.optJSONArray("list") ?: JSONArray()
            val tracks = JSONArray()
            for (i in 0 until arr.length()) {
                val r = arr.optJSONObject(i) ?: continue
                saavnObjToTrack(r, "")?.let { tracks.put(it) }
            }
            return JSONObject()
                .put("title", htmlUnescape(pl.optString("title", "Playlist")))
                .put("subtitle", "${tracks.length()} tracks")
                .put("artwork", upgradeArt(pl.optString("image")))
                .put("tracks", tracks)
        }
        if (id.startsWith("jsalb:")) {
            val aid = id.removePrefix("jsalb:")
            val alb = JSONObject(httpGet("https://www.jiosaavn.com/api.php?__call=content.getAlbumDetails&_format=json&_marker=0&ctx=web6dot0&api_version=4&albumid=${enc(aid)}"))
            val arr = alb.optJSONArray("list") ?: JSONArray()
            val tracks = JSONArray()
            for (i in 0 until arr.length()) {
                val r = arr.optJSONObject(i) ?: continue
                saavnObjToTrack(r, "")?.let { tracks.put(it) }
            }
            return JSONObject()
                .put("title", htmlUnescape(alb.optString("title", "Album")))
                .put("subtitle", "${tracks.length()} tracks · ${alb.optString("year")}")
                .put("artwork", upgradeArt(alb.optString("image")))
                .put("tracks", tracks)
        }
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
                        language = "English",
                        genre = "",
                        year = 0,
                        playCount = item.optLong("rank", 0),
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
        val query = if (id.startsWith("amalbum:")) URLDecoder.decode(id.removePrefix("amalbum:"), "UTF-8") else id
        val hits = searchSaavnTracks(query, 35, 1, "", "")
        val tracks = JSONArray()
        hits.forEach { tracks.put(it) }
        val firstArt = if (hits.isNotEmpty()) hits[0].optString("artwork") else ""
        return JSONObject()
            .put("title", query)
            .put("subtitle", "${tracks.length()} tracks")
            .put("artwork", firstArt)
            .put("tracks", tracks)
    }

    fun related(title: String, artist: String, page: Int = 1, latestOnly: Boolean = false): JSONObject {
        val cleanArtist = artist.split(",", "&", "feat.", "ft.").firstOrNull()?.trim().orEmpty()
        val baseQ = cleanArtist.ifBlank { title }
        val (primary, total) = searchSaavnTracksWithTotal(baseQ, 40, page, "", "")
        val secondary = if (page == 1) searchSaavnTracks("$baseQ hits", 25, 1, "", "") else emptyList()

        val rawMerged = ArrayList<JSONObject>()
        val seen = HashSet<String>()
        for (t in primary + secondary) {
            val id = t.optString("videoId")
            if (id.isNotBlank() && seen.add(id)) rawMerged.add(t)
        }
        val merged = if (latestOnly) {
            val recent = rawMerged.filter { val yr = it.optInt("year", 0); yr == 0 || yr >= currentYear - 4 }
            if (recent.size >= 4) recent else rawMerged
        } else {
            rawMerged
        }
        val ordered = if (latestOnly) {
            merged.sortedWith(compareByDescending<JSONObject> { it.optInt("year", 0) }.thenByDescending { it.optLong("playCount", 0L) })
        } else {
            merged.sortedWith(compareByDescending<JSONObject> { if (it.optInt("year", 0) >= currentYear - 2) 1 else 0 }.thenByDescending { it.optLong("playCount", 0L) })
        }

        val tracksJson = JSONArray()
        val artistTracksJson = JSONArray()
        val artists = JSONArray()
        val seenArtists = HashSet<String>()

        for (t in ordered) {
            tracksJson.put(t)
            if (cleanArtist.isNotBlank() && t.optString("artist").lowercase().contains(cleanArtist.lowercase())) {
                artistTracksJson.put(t)
            }
            val ar = t.optString("artist").split(",", "&").firstOrNull()?.trim().orEmpty()
            if (ar.isNotBlank() && seenArtists.add(ar.lowercase()) && artists.length() < 16) {
                artists.put(
                    JSONObject()
                        .put("id", "ar-${enc(ar)}")
                        .put("name", ar)
                        .put("artwork", t.optString("artwork"))
                        .put("language", t.optString("language"))
                        .put("subscribers", t.optString("language")),
                )
            }
        }
        if (artistTracksJson.length() == 0) {
            for (i in 0 until minOf(tracksJson.length(), 15)) artistTracksJson.put(tracksJson.getJSONObject(i))
        }

        return JSONObject()
            .put("tracks", tracksJson)
            .put("artistTracks", artistTracksJson)
            .put("artists", artists)
            .put("hasMore", total > page * 40)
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
                return JSONObject().put("source", "LRCLIB (Synced)").put("synced", true).put("lines", parseLrc(synced)).put("plain", plain.ifBlank { synced })
            }
            if (plain.isNotBlank()) {
                return JSONObject().put("source", "LRCLIB (Plain)").put("synced", false).put("lines", JSONArray()).put("plain", plain)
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
                    return JSONObject().put("source", "LRCLIB (Synced)").put("synced", true).put("lines", parseLrc(synced)).put("plain", plain.ifBlank { synced })
                }
                if (plain.isNotBlank()) {
                    return JSONObject().put("source", "LRCLIB (Plain)").put("synced", false).put("lines", JSONArray()).put("plain", plain)
                }
            }
        } catch (_: Exception) {
        }
        return JSONObject().put("source", "None").put("synced", false).put("lines", JSONArray()).put("plain", "Lyrics not available for this track yet.")
    }

    fun radio(q: String, tag: String): JSONObject {
        val url = when {
            q.isNotBlank() -> "https://de1.api.radio-browser.info/json/stations/byname/${enc(q.trim())}?limit=30&hidebroken=true&order=votes&reverse=true"
            tag.isNotBlank() -> "https://de1.api.radio-browser.info/json/stations/bytag/${enc(tag.trim())}?limit=30&hidebroken=true&order=votes&reverse=true"
            else -> "https://de1.api.radio-browser.info/json/stations/topvote/30?hidebroken=true"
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
        for (row in lines.drop(1).take(60)) {
            val cols = parseCsvRow(row)
            val t = cols.getOrNull(titleIdx)?.trim('"', ' ').orEmpty()
            val a = cols.getOrNull(artistIdx)?.trim('"', ' ').orEmpty()
            if (t.isBlank()) continue
            artists.add(a)
            val hits = searchSaavnTracks("$a $t", 1, 1, "", "")
            if (hits.isNotEmpty()) tracks.put(hits[0])
            else tracks.put(makeTrack("csv-${t.hashCode()}", t, a.ifBlank { "Artist" }, "", 0, "", "", "", 0, 0, "spotify-import", ""))
        }
        return JSONObject()
            .put("service", "csv")
            .put("title", name)
            .put("subtitle", "${tracks.length()} tracks imported")
            .put("tracks", tracks)
            .put("detectedGenres", JSONArray())
            .put("detectedLanguages", JSONArray())
            .put("detectedArtists", JSONArray(artists.take(15)))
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
            for (i in 0 until minOf(trackList.length(), 50)) {
                val item = trackList.optJSONObject(i) ?: continue
                val t = item.optString("title")
                val a = item.optString("subtitle")
                if (t.isBlank()) continue
                artists.add(a)
                val hits = searchSaavnTracks("$a $t", 1, 1, "", "")
                if (hits.isNotEmpty()) tracks.put(hits[0])
                else tracks.put(makeTrack("sp-$i-${t.hashCode()}", t, a, "", item.optInt("duration", 0) / 1000, "", "", "", 0, 0, "spotify-import", ""))
            }
            return JSONObject()
                .put("service", "spotify")
                .put("title", title)
                .put("subtitle", "${tracks.length()} tracks imported from Spotify")
                .put("tracks", tracks)
                .put("detectedGenres", JSONArray())
                .put("detectedLanguages", JSONArray())
                .put("detectedArtists", JSONArray(artists.take(15)))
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
        if (videoId.startsWith("js-")) {
            resolveJioSaavnById(videoId.removePrefix("js-"))?.let {
                streamCache[videoId] = it to (System.currentTimeMillis() + 20 * 60_000L)
                return it
            }
        }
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
        if (!title.isNullOrBlank()) {
            findJioSaavnStreamByQuery(title, artist.orEmpty(), durationSec)?.let {
                streamCache[videoId] = it to (System.currentTimeMillis() + 20 * 60_000L)
                return it
            }
        }
        return null
    }

    private fun fetchSaavnTrendingSongs(lang: String): List<JSONObject> {
        val out = ArrayList<JSONObject>()
        try {
            val url = "https://www.jiosaavn.com/api.php?__call=content.getTrending&_format=json&_marker=0&ctx=web6dot0&api_version=4&entity_type=song&entity_language=${enc(lang)}"
            val arr = JSONArray(httpGet(url, "L=$lang"))
            for (i in 0 until arr.length()) {
                val r = arr.optJSONObject(i) ?: continue
                saavnObjToTrack(r, "")?.let { out.add(it) }
            }
        } catch (_: Exception) {
        }
        return out
    }

    private fun searchSaavnTracks(query: String, limit: Int, page: Int, langFilter: String, genreHint: String): List<JSONObject> =
        searchSaavnTracksWithTotal(query, limit, page, langFilter, genreHint).first

    private fun searchSaavnTracksWithTotal(query: String, limit: Int, page: Int, langFilter: String, genreHint: String): Pair<List<JSONObject>, Int> {
        val out = ArrayList<JSONObject>()
        var total = 0
        try {
            val url = "https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&ctx=web6dot0&api_version=4&n=$limit&p=$page&q=${enc(query)}"
            val cookie = if (langFilter in saavnSupportedLangs) "L=$langFilter" else null
            val json = JSONObject(httpGet(url, cookie))
            total = json.optInt("total", 0)
            val results = json.optJSONArray("results") ?: return out to total
            for (i in 0 until results.length()) {
                val r = results.optJSONObject(i) ?: continue
                val t = saavnObjToTrack(r, genreHint) ?: continue
                if (langFilter.isNotBlank() && t.optString("language").lowercase() != langFilter.lowercase()) continue
                out.add(t)
            }
        } catch (_: Exception) {
        }
        return out to total
    }

    private fun searchSaavnPlaylists(query: String, limit: Int, page: Int, langFilter: String): List<JSONObject> {
        val out = ArrayList<JSONObject>()
        try {
            val url = "https://www.jiosaavn.com/api.php?__call=search.getPlaylistResults&_format=json&_marker=0&ctx=web6dot0&api_version=4&n=$limit&p=$page&q=${enc(query)}"
            val cookie = if (langFilter in saavnSupportedLangs) "L=$langFilter" else null
            val results = JSONObject(httpGet(url, cookie)).optJSONArray("results") ?: return out
            for (i in 0 until results.length()) {
                val p = results.optJSONObject(i) ?: continue
                val id = p.optString("id")
                val title = htmlUnescape(p.optString("title"))
                val more = p.optJSONObject("more_info")
                val pLang = more?.optString("language").orEmpty().lowercase()
                if (id.isBlank() || title.isBlank()) continue
                if (langFilter.isNotBlank() && pLang.isNotBlank() && pLang != langFilter.lowercase()) continue
                val count = more?.optString("song_count").orEmpty()
                out.add(
                    JSONObject()
                        .put("id", "jspl:$id")
                        .put("title", title)
                        .put("subtitle", if (count.isNotBlank()) "$count tracks · Playlist" else "Playlist")
                        .put("artwork", upgradeArt(p.optString("image")))
                        .put("kind", "playlist"),
                )
            }
        } catch (_: Exception) {
        }
        return out
    }

    private fun saavnObjToTrack(r: JSONObject, genreHint: String): JSONObject? {
        val sid = r.optString("id")
        val title = htmlUnescape(r.optString("title"))
        if (sid.isBlank() || title.isBlank()) return null
        val more = r.optJSONObject("more_info")
        val primaries = more?.optJSONObject("artistMap")?.optJSONArray("primary_artists")
        val artistName = buildString {
            if (primaries != null && primaries.length() > 0) {
                for (j in 0 until minOf(primaries.length(), 2)) {
                    if (j > 0) append(", ")
                    append(htmlUnescape(primaries.optJSONObject(j)?.optString("name").orEmpty()))
                }
            }
        }.ifBlank { htmlUnescape(r.optString("subtitle").substringBefore("-").trim()).ifBlank { "Artist" } }
        val apiLang = r.optString("language").trim()
        val finalLang = if (apiLang.isNotBlank()) capLang(apiLang) else detectLanguage(title, artistName)
        val year = r.optString("year").toIntOrNull()
            ?: more?.optString("release_date")?.take(4)?.toIntOrNull()
            ?: 0
        val playCount = r.optString("play_count").toLongOrNull() ?: r.optLong("play_count", 0L)
        return makeTrack(
            id = "js-$sid",
            title = title,
            artist = artistName,
            album = htmlUnescape(more?.optString("album").orEmpty()),
            durationSec = more?.optString("duration")?.toIntOrNull() ?: 0,
            artwork = upgradeArt(r.optString("image")),
            language = finalLang,
            genre = genreHint,
            year = year,
            playCount = playCount,
            source = "youtube",
            previewUrl = "",
        )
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
        language: String,
        genre: String,
        year: Int,
        playCount: Long,
        source: String,
        previewUrl: String,
    ): JSONObject {
        val obj = JSONObject()
            .put("id", id)
            .put("videoId", id)
            .put("title", title)
            .put("artist", artist)
            .put("artists", JSONArray().put(artist))
            .put("album", album)
            .put("durationSec", durationSec)
            .put("artwork", artwork)
            .put("language", language.ifBlank { detectLanguage(title, artist) })
            .put("source", source)
            .put("previewUrl", previewUrl)
            .put("explicit", false)
        if (genre.isNotBlank()) obj.put("genre", genre)
        if (year > 1950) obj.put("year", year)
        if (playCount > 0) obj.put("playCount", playCount)
        return obj
    }

    private fun detectLanguage(title: String, artist: String): String {
        val text = "$title $artist".lowercase()
        return when {
            Regex("[\\u0C00-\\u0C7F]|telugu|tollywood|sid sriram|dsp|thaman|pushpa|devara|kalki|guntur kaaram|rrr|salaar").containsMatchIn(text) -> "Telugu"
            Regex("[\\u0B80-\\u0BFF]|tamil|kollywood|anirudh|ar rahman|yuvan|harris jayaraj|gv prakash").containsMatchIn(text) -> "Tamil"
            Regex("[\\u0C80-\\u0CFF]|kannada|sandalwood").containsMatchIn(text) -> "Kannada"
            Regex("[\\u0D00-\\u0D7F]|malayalam|mollywood|sushin shyam|jakes bejoy").containsMatchIn(text) -> "Malayalam"
            Regex("[\\u0A00-\\u0A7F]|punjabi|diljit|ap dhillon|karan aujla|sidhu|shubh").containsMatchIn(text) -> "Punjabi"
            Regex("[\\u0900-\\u097F]|arijit|shreya|pritam|bollywood|hindi|jubin|badshah|neha kakkar|atif aslam").containsMatchIn(text) -> "Hindi"
            Regex("spanish|reggaeton|bad bunny|j balvin|shakira|karol g").containsMatchIn(text) -> "Spanish"
            Regex("korean|k-pop|bts|blackpink|newjeans|jungkook").containsMatchIn(text) -> "Korean"
            else -> "English"
        }
    }

    private fun capLang(lang: String): String =
        if (lang.isBlank()) "English" else lang.trim().replaceFirstChar { it.uppercaseChar() }

    private fun upgradeArt(url: String): String =
        url.replace("150x150", "500x500").replace("50x50", "500x500").replace("http://", "https://")

    private fun jsonList(arr: JSONArray?): List<String> {
        if (arr == null) return emptyList()
        val out = ArrayList<String>()
        for (i in 0 until arr.length()) {
            val s = arr.optString(i).trim()
            if (s.isNotEmpty()) out.add(s)
        }
        return out
    }

    private fun parseLrc(lrc: String): JSONArray {
        val arr = JSONArray()
        val re = Regex("^\\[(\\d+):(\\d+(?:\\.\\d+)?)\\]\\s*(.*)$")
        for (row in lrc.lines()) {
            val m = re.find(row.trim()) ?: continue
            val mins = m.groupValues[1].toDoubleOrNull() ?: continue
            val secs = m.groupValues[2].toDoubleOrNull() ?: continue
            val txt = m.groupValues[3].trim()
            if (txt.isNotEmpty()) arr.put(JSONObject().put("timeMs", ((mins * 60 + secs) * 1000).toLong()).put("text", txt))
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

    private fun httpGet(url: String, cookie: String? = null): String {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 7000
            readTimeout = 8000
            instanceFollowRedirects = true
            setRequestProperty("User-Agent", ua)
            if (!cookie.isNullOrBlank()) setRequestProperty("Cookie", cookie)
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
