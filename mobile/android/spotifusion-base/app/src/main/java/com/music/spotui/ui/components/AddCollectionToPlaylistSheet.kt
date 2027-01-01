package com.music.spotui.ui.components

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.myspoti.api.MergePlan
import app.myspoti.api.PlaylistMerge
import app.myspoti.engine.R
import app.myspoti.host.android.MyspotiRuntime
import com.bumptech.glide.integration.compose.CrossFade
import com.bumptech.glide.integration.compose.ExperimentalGlideComposeApi
import com.bumptech.glide.integration.compose.GlideImage
import com.bumptech.glide.integration.compose.placeholder
import com.music.spotui.data.api.Api
import com.music.spotui.data.api.EditablePlaylist
import com.music.spotui.data.api.EditablePlaylists
import com.music.spotui.data.api.ProfileCache
import com.music.spotui.ui.theme.AppAccent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

private val collectionAddScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

/**
 * Adds every song in an album or playlist ([sourceUri]) to one of the user's own playlists
 * (or a brand new playlist). If the target already contains some of those songs, asks whether
 * to add all or skip duplicates.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalGlideComposeApi::class)
@Composable
fun AddCollectionToPlaylistSheet(
    sourceUri: String,
    title: String,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    val appContext = context.applicationContext
    var playlists by remember { mutableStateOf<List<EditablePlaylist>?>(null) }
    var creating by remember { mutableStateOf(false) }
    var newName by remember { mutableStateOf(title) }
    var checking by remember { mutableStateOf(false) }
    var duplicateChoice by remember { mutableStateOf<Pair<EditablePlaylist, MergePlan>?>(null) }
    val scope = rememberCoroutineScope()

    suspend fun loadEditablePlaylists(): List<EditablePlaylist> = withContext(Dispatchers.IO) {
        ProfileCache.ensure(context)
        val sourceId = sourceUri.substringAfterLast(':')
        val loaded = runCatching { EditablePlaylists.load() }.getOrDefault(emptyList())
        loaded.filter { !it.isFolder && it.id != sourceId }
    }

    LaunchedEffect(sourceUri) {
        playlists = withTimeoutOrNull(12_000L) { loadEditablePlaylists() } ?: emptyList()
    }

    suspend fun commitTracks(targetUri: String, uris: List<String>) {
        val addable = PlaylistMerge.addable(uris)
        for (chunk in addable.chunked(PlaylistMerge.CHUNK)) {
            MyspotiRuntime.api.playlists.addTracks(targetUri, chunk)
        }
    }

    fun finishAdd(target: EditablePlaylist, uris: List<String>) {
        onDismiss()
        if (uris.isEmpty()) return
        val addedToast = "Added ${uris.size} ${if (uris.size == 1) "song" else "songs"} to ${target.name}"
        val failedToast = appContext.getString(R.string.playlist_change_refused)
        val targetUri = "spotify:playlist:${target.id}"
        collectionAddScope.launch {
            runCatching {
                withContext(Dispatchers.IO) { commitTracks(targetUri, uris) }
                Api.HomeCache.contextPages.remove(targetUri)
                Api.HomeCache.library = null
                Api.HomeCache.libraryRoot = null
                Toast.makeText(appContext, addedToast, Toast.LENGTH_SHORT).show()
            }.onFailure {
                Toast.makeText(appContext, failedToast, Toast.LENGTH_SHORT).show()
            }
        }
    }

    fun pick(target: EditablePlaylist) {
        if (checking) return
        checking = true
        val targetUri = "spotify:playlist:${target.id}"
        scope.launch {
            val plan = runCatching {
                withContext(Dispatchers.IO) { PlaylistMerge.plan(MyspotiRuntime.api, sourceUri, targetUri) }
            }.getOrNull()
            checking = false
            when {
                plan == null -> Toast.makeText(appContext, R.string.playlist_change_refused, Toast.LENGTH_SHORT).show()
                plan.all.isEmpty() -> onDismiss()
                plan.duplicateCount > 0 -> duplicateChoice = target to plan
                else -> finishAdd(target, plan.all)
            }
        }
    }

    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = Color(0xFF282828)) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 16.dp)) {
            Text(
                text = "Add to another playlist",
                color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(horizontal = 20.dp),
            )
            if (title.isNotBlank()) Text(
                text = title, color = Color(0xFFB3B3B3), fontSize = 13.sp,
                maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 2.dp, bottom = 12.dp),
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth().clickable { creating = true }
                    .padding(horizontal = 20.dp, vertical = 10.dp),
            ) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier.size(48.dp).clip(RoundedCornerShape(4.dp)).background(Color(0xFF3E3E3E)),
                ) { Icon(Icons.Default.Add, null, tint = Color.White) }
                Spacer(Modifier.width(14.dp))
                Text(stringResource(R.string.add_to_playlist_new_playlist_button_text), color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
            }
            val list = playlists
            if (list == null || checking) {
                Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = AppAccent)
                }
            } else {
                LazyColumn(Modifier.heightIn(max = 360.dp)) {
                    items(list, key = { it.id }) { p ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.fillMaxWidth().clickable { pick(p) }
                                .padding(horizontal = 20.dp, vertical = 8.dp),
                        ) {
                            GlideImage(
                                transition = CrossFade, model = p.imageUrl, contentDescription = null,
                                contentScale = ContentScale.Crop,
                                loading = placeholder(R.drawable.placeholder),
                                failure = placeholder(R.drawable.placeholder),
                                modifier = Modifier.size(48.dp).clip(RoundedCornerShape(4.dp)),
                            )
                            Spacer(Modifier.width(14.dp))
                            Text(
                                p.name, color = Color.White, fontSize = 15.sp,
                                maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f),
                            )
                        }
                    }
                }
            }
        }
    }

    duplicateChoice?.let { (target, plan) ->
        AlertDialog(
            onDismissRequest = { duplicateChoice = null },
            containerColor = Color(0xFF282828),
            title = {
                Text(
                    text = if (plan.duplicateCount == 1) "Already in playlist" else "${plan.duplicateCount} songs already in playlist",
                    color = Color.White, fontWeight = FontWeight.Bold,
                )
            },
            text = {
                Text(
                    text = "${plan.duplicateCount} of these songs are already in \"${target.name}\". Would you like to skip duplicates or add all anyway?",
                    color = Color(0xFFB3B3B3),
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    duplicateChoice = null
                    finishAdd(target, plan.fresh)
                }) { Text("Skip duplicates", color = AppAccent, fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = {
                    duplicateChoice = null
                    finishAdd(target, plan.all)
                }) { Text("Add all", color = Color.White) }
            },
        )
    }

    if (creating) {
        AlertDialog(
            onDismissRequest = { creating = false },
            containerColor = Color(0xFF282828),
            title = { Text(stringResource(R.string.add_to_playlist_new_playlist_button_text), color = Color.White, fontWeight = FontWeight.Bold) },
            text = {
                OutlinedTextField(
                    value = newName, onValueChange = { newName = it }, singleLine = true,
                    placeholder = { Text("Playlist name", color = Color(0xFF7F7F7F)) },
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedTextColor = Color.White, unfocusedTextColor = Color.White,
                        focusedBorderColor = AppAccent, unfocusedBorderColor = Color(0xFF535353),
                        cursorColor = AppAccent,
                    ),
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    val trimmed = newName.trim().ifBlank { title.ifBlank { "My Playlist" } }
                    creating = false
                    checking = true
                    scope.launch {
                        runCatching {
                            val uris = withContext(Dispatchers.IO) { PlaylistMerge.sourceTracks(MyspotiRuntime.api, sourceUri) }
                            withContext(Dispatchers.IO) {
                                val uri = MyspotiRuntime.api.playlists.create(trimmed)
                                if (uris.isNotEmpty()) commitTracks(uri, uris)
                            }
                            uris.size
                        }.onSuccess { count ->
                            checking = false
                            Api.HomeCache.library = null
                            Api.HomeCache.libraryRoot = null
                            onDismiss()
                            val msg = "Added $count ${if (count == 1) "song" else "songs"} to $trimmed"
                            Toast.makeText(appContext, msg, Toast.LENGTH_SHORT).show()
                        }.onFailure {
                            checking = false
                            Toast.makeText(appContext, R.string.playlist_change_refused, Toast.LENGTH_SHORT).show()
                        }
                    }
                }) { Text("Create", color = AppAccent, fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { creating = false }) { Text(stringResource(R.string.add_to_playlist_button_cancel), color = Color(0xFFB3B3B3)) }
            },
        )
    }
}
