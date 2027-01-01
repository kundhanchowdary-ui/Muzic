package com.music.spotui.ui.components

import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.music.spotui.data.api.Api
import com.music.spotui.data.api.EditablePlaylist
import com.music.spotui.data.api.EditablePlaylists
import com.music.spotui.data.api.PlaylistPortability
import com.music.spotui.ui.theme.AppAccent
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlaylistPortabilitySheet(onDismiss: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var activeTab by remember { mutableIntStateOf(0) } // 0 = Import, 1 = Export

    // Import state
    var importName by remember { mutableStateOf("") }
    var parsedRows by remember { mutableStateOf<List<PlaylistPortability.CsvTrackRow>>(emptyList()) }
    var pickedFileName by remember { mutableStateOf("") }
    var importing by remember { mutableStateOf(false) }
    var importProgressDone by remember { mutableIntStateOf(0) }
    var importProgressTotal by remember { mutableIntStateOf(0) }
    var importStatus by remember { mutableStateOf<String?>(null) }

    // Export state
    var playlists by remember { mutableStateOf<List<EditablePlaylist>>(emptyList()) }
    var loadingPlaylists by remember { mutableStateOf(false) }
    var selectedPlaylist by remember { mutableStateOf<EditablePlaylist?>(null) }
    var exportFormat by remember { mutableStateOf(PlaylistPortability.ExportFormat.CSV) }
    var exporting by remember { mutableStateOf(false) }

    LaunchedEffect(activeTab) {
        if (activeTab == 1 && playlists.isEmpty()) {
            loadingPlaylists = true
            val liked = EditablePlaylist(Api.LIKED_SONGS_ID, "Liked Songs", 0, null)
            val editable = runCatching { EditablePlaylists.load() }.getOrDefault(emptyList())
            playlists = listOf(liked) + editable
            selectedPlaylist = liked
            loadingPlaylists = false
        }
    }

    val csvPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val fileName = runCatching {
                ctx.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                    if (c.moveToFirst()) c.getString(0) else null
                }
            }.getOrNull().orEmpty().ifBlank { "Imported Playlist" }
            val text = withContext(Dispatchers.IO) {
                runCatching { ctx.contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.readText() }.getOrNull()
            }
            if (text.isNullOrBlank()) {
                importStatus = "Could not read file."
                return@launch
            }
            val rows = withContext(Dispatchers.Default) { PlaylistPortability.parseExportifyCsv(text) }
            pickedFileName = fileName
            parsedRows = rows
            if (importName.isBlank()) {
                importName = fileName.substringBeforeLast('.')
            }
            importStatus = if (rows.isEmpty()) "No valid tracks found in CSV." else "Ready: ${rows.size} tracks found."
        }
    }

    val exportSaver = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument(exportFormat.mimeType),
    ) { uri ->
        val pl = selectedPlaylist ?: return@rememberLauncherForActivityResult
        if (uri == null) return@rememberLauncherForActivityResult
        exporting = true
        scope.launch {
            val res = runCatching {
                val content = PlaylistPortability.exportPlaylist(pl.id, pl.name, exportFormat)
                withContext(Dispatchers.IO) {
                    ctx.contentResolver.openOutputStream(uri)?.use { out ->
                        out.write(content.toByteArray(Charsets.UTF_8))
                    } ?: error("Cannot open destination file")
                }
            }
            exporting = false
            if (res.isSuccess) {
                Toast.makeText(ctx, "Exported ${pl.name} (${exportFormat.extension.uppercase()})", Toast.LENGTH_SHORT).show()
            } else {
                Toast.makeText(ctx, "Export failed: ${res.exceptionOrNull()?.message ?: "unknown error"}", Toast.LENGTH_LONG).show()
            }
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = Color(0xFF1F1F1F),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .navigationBarsPadding()
                .padding(bottom = 24.dp),
        ) {
            Text(
                text = "Import / Export Playlists",
                color = Color.White,
                fontSize = 20.sp,
                fontWeight = FontWeight.Bold,
            )
            Spacer(Modifier.height(14.dp))

            // Tab pills
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                listOf("Import CSV", "Export Playlist").forEachIndexed { idx, label ->
                    val selected = activeTab == idx
                    Text(
                        text = label,
                        color = if (selected) Color.Black else Color.White,
                        fontSize = 14.sp,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(if (selected) AppAccent else Color(0xFF2E2E2E))
                            .clickable { activeTab = idx }
                            .padding(horizontal = 18.dp, vertical = 9.dp),
                    )
                }
            }
            Spacer(Modifier.height(16.dp))

            if (activeTab == 0) {
                // Exportify.net guide box
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0xFF282828))
                        .border(1.dp, AppAccent.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = "How to export from Spotify (exportify.net)",
                        color = AppAccent,
                        fontSize = 13.5.sp,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        text = "1. Open exportify.net and sign in with Spotify.\n" +
                            "2. Click Export on any playlist to download its .csv file.\n" +
                            "3. Tap Choose CSV file below to import it straight into your library.",
                        color = Color(0xFFDADADA),
                        fontSize = 12.5.sp,
                        lineHeight = 18.sp,
                    )
                    Text(
                        text = "Open exportify.net",
                        color = Color.Black,
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier
                            .padding(top = 4.dp)
                            .clip(RoundedCornerShape(50))
                            .background(Color.White)
                            .clickable {
                                runCatching {
                                    ctx.startActivity(
                                        Intent(Intent.ACTION_VIEW, Uri.parse("https://exportify.net"))
                                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                                    )
                                }
                            }
                            .padding(horizontal = 14.dp, vertical = 7.dp),
                    )
                }

                Spacer(Modifier.height(14.dp))
                OutlinedTextField(
                    value = importName,
                    onValueChange = { importName = it },
                    label = { Text("New playlist name", color = Color(0xFFB3B3B3)) },
                    placeholder = { Text("e.g. costello&chill", color = Color(0xFF6A6A6A)) },
                    singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedTextColor = Color.White,
                        unfocusedTextColor = Color.White,
                        focusedBorderColor = AppAccent,
                        unfocusedBorderColor = Color(0xFF444444),
                        cursorColor = AppAccent,
                    ),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = "Choose CSV file",
                        color = Color.White,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .border(1.dp, Color.White.copy(alpha = 0.5f), RoundedCornerShape(50))
                            .clickable(enabled = !importing) {
                                csvPicker.launch(arrayOf("text/csv", "text/comma-separated-values", "application/csv", "*/*"))
                            }
                            .padding(horizontal = 18.dp, vertical = 10.dp),
                    )
                    if (parsedRows.isNotEmpty()) {
                        Text(
                            text = if (importing) "Importing…" else "Import ${parsedRows.size} tracks",
                            color = Color.Black,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(if (importing) Color(0xFF888888) else AppAccent)
                                .clickable(enabled = !importing) {
                                    importing = true
                                    importProgressDone = 0
                                    importProgressTotal = parsedRows.size
                                    importStatus = "Creating playlist and matching tracks…"
                                    scope.launch {
                                        val res = runCatching {
                                            PlaylistPortability.importCsvAsPlaylist(
                                                playlistName = importName.ifBlank { pickedFileName.substringBeforeLast('.') },
                                                rows = parsedRows,
                                                onProgress = { done, total ->
                                                    importProgressDone = done
                                                    importProgressTotal = total
                                                },
                                            )
                                        }
                                        importing = false
                                        if (res.isSuccess) {
                                            val r = res.getOrThrow()
                                            importStatus = "Imported ${r.importedCount}/${r.totalRows} tracks into \"${r.playlistName}\"" +
                                                (if (r.skippedCount > 0) " (${r.skippedCount} skipped)" else "") + "."
                                            parsedRows = emptyList()
                                            Toast.makeText(ctx, importStatus, Toast.LENGTH_LONG).show()
                                        } else {
                                            importStatus = "Import failed: ${res.exceptionOrNull()?.message ?: "unknown error"}"
                                        }
                                    }
                                }
                                .padding(horizontal = 18.dp, vertical = 10.dp),
                        )
                    }
                }
                if (importing && importProgressTotal > 0) {
                    Spacer(Modifier.height(12.dp))
                    LinearProgressIndicator(
                        progress = { importProgressDone.toFloat() / importProgressTotal.toFloat() },
                        color = AppAccent,
                        trackColor = Color(0xFF333333),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Text(
                        text = "$importProgressDone / $importProgressTotal tracks processed",
                        color = Color(0xFFB3B3B3),
                        fontSize = 12.sp,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
                if (pickedFileName.isNotBlank()) {
                    Text(
                        text = "File: $pickedFileName",
                        color = Color(0xFFB3B3B3),
                        fontSize = 12.sp,
                        modifier = Modifier.padding(top = 10.dp),
                    )
                }
                importStatus?.let {
                    Text(
                        text = it,
                        color = if (it.startsWith("Import failed") || it.startsWith("No valid") || it.startsWith("Could not")) Color(0xFFFF8A65) else AppAccent,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(top = 6.dp),
                    )
                }
            } else {
                Text("Format", color = Color(0xFFB3B3B3), fontSize = 12.5.sp)
                Spacer(Modifier.height(8.dp))
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                ) {
                    PlaylistPortability.ExportFormat.entries.forEach { fmt ->
                        val selected = exportFormat == fmt
                        Text(
                            text = fmt.label,
                            color = if (selected) Color.Black else Color.White,
                            fontSize = 13.sp,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(if (selected) AppAccent else Color(0xFF2E2E2E))
                                .clickable { exportFormat = fmt }
                                .padding(horizontal = 14.dp, vertical = 8.dp),
                        )
                    }
                }
                Spacer(Modifier.height(14.dp))
                Text("Choose playlist", color = Color(0xFFB3B3B3), fontSize = 12.5.sp)
                Spacer(Modifier.height(8.dp))
                if (loadingPlaylists) {
                    Text("Loading playlists…", color = Color(0xFFB3B3B3), fontSize = 13.sp)
                } else {
                    playlists.forEach { pl ->
                        val selected = selectedPlaylist?.id == pl.id
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (selected) Color(0xFF2E2E2E) else Color.Transparent)
                                .clickable { selectedPlaylist = pl }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                        ) {
                            Text(
                                text = pl.name,
                                color = if (selected) AppAccent else Color.White,
                                fontSize = 15.sp,
                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                                modifier = Modifier.weight(1f),
                            )
                            if (selected) {
                                Text("Selected", color = AppAccent, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }
                Spacer(Modifier.height(14.dp))
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(50))
                        .background(if (selectedPlaylist != null && !exporting) AppAccent else Color(0xFF444444))
                        .clickable(enabled = selectedPlaylist != null && !exporting) {
                            val pl = selectedPlaylist ?: return@clickable
                            val safeName = pl.name.replace(Regex("[^a-zA-Z0-9._& -]"), "_").ifBlank { "playlist" }
                            exportSaver.launch("$safeName.${exportFormat.extension}")
                        }
                        .padding(vertical = 12.dp),
                ) {
                    Text(
                        text = if (exporting) "Exporting…" else "Export ${selectedPlaylist?.name.orEmpty()}",
                        color = Color.Black,
                        fontSize = 14.5.sp,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
        }
    }
}
