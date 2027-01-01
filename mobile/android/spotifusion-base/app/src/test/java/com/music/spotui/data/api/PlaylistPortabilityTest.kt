package com.music.spotui.data.api

import org.junit.Assert.assertEquals
import org.junit.Test

class PlaylistPortabilityTest {
    @Test
    fun parseExportifyCsv_parsesQuotedUnicodeAndMultiArtistRows() {
        val sample = "\uFEFF" + listOf(
            "Track URI,ISRC,Track Name,Album Name,Artist Name(s),Release Date,Duration (ms),Popularity",
            "spotify:track:1MT8CFXDv7qq0bf0sUpire,DECE72400941,\"Nokia 3310 - Bonus Track\",\"2000\",\"Pashanim\",2024-06-13,129733,57",
            "spotify:track:1JjHQ4lfAjbDq7wmOmH9wM,DECE72501246,\"Shabab(e)s im VIP\",\"grünewürfelflow\",\"Pashanim;Ceren\",2025-04-30,115555,69",
            "spotify:track:7xp8x6Ln0mUvx5BEjDQEYO,DEZC62124948,\"amore çok\",\"amore, \"\"live\"\"\",\"ALCATRAZ;Pashanim\",2021-10-01,213000,60",
        ).joinToString("\n")

        val rows = PlaylistPortability.parseExportifyCsv(sample)
        assertEquals(3, rows.size)
        assertEquals("spotify:track:1MT8CFXDv7qq0bf0sUpire", rows[0].trackUri)
        assertEquals("Nokia 3310 - Bonus Track", rows[0].trackName)
        assertEquals(129733L, rows[0].durationMs)

        assertEquals("grünewürfelflow", rows[1].albumName)
        assertEquals("Pashanim;Ceren", rows[1].artistNames)

        assertEquals("amore çok", rows[2].trackName)
        assertEquals("amore, \"live\"", rows[2].albumName)
        assertEquals("ALCATRAZ;Pashanim", rows[2].artistNames)
    }
}
