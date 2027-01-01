package com.music.spotui.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Text
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import androidx.navigation.NavController
import app.myspoti.engine.R
import com.bumptech.glide.integration.compose.CrossFade
import com.bumptech.glide.integration.compose.ExperimentalGlideComposeApi
import com.bumptech.glide.integration.compose.GlideImage
import com.bumptech.glide.integration.compose.placeholder
import com.music.spotui.di.Haptics
import com.music.spotui.di.SongPlayer
import com.music.spotui.ui.theme.AppAccent
import com.music.spotui.ui.theme.AppBackground
import com.music.spotui.ui.theme.AppPalette
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

/**
 * The "play queue" — the track that's playing now plus everything coming up
 * (Spotify's Queue view). Tapping an upcoming track jumps straight to it;
 * holding a song or dragging its handle reorders it while neighbors slide to make room;
 * swiping a row smoothly collapses it and slides remaining tracks up.
 */
@OptIn(ExperimentalGlideComposeApi::class, ExperimentalMaterial3Api::class)
@Composable
fun QueueScreen(navController: NavController) {
    DisposableEffect(Unit) {
        SongPlayer.watchQueue(true)
        onDispose { SongPlayer.watchQueue(false) }
    }
    val q by SongPlayer.engineQueue
    val scope = rememberCoroutineScope()
    var editMode by remember { mutableStateOf(false) }
    var selectedKeys by remember { mutableStateOf(emptySet<String>()) }
    var removingKeys by remember { mutableStateOf(emptySet<String>()) }
    val hasUpcoming = q.queued.isNotEmpty() || q.nextUp.isNotEmpty()

    // Index-free stable keys so LazyColumn's animateItem() tracks identity across removals & reorders.
    fun buildKeyed(prefix: String, items: List<SongPlayer.QueueItem>): List<Pair<String, SongPlayer.QueueItem>> {
        val counts = HashMap<String, Int>()
        return items.map { item ->
            val base = "$prefix:${item.uid.ifBlank { item.uri }}"
            val n = counts[base] ?: 0
            counts[base] = n + 1
            val key = if (n == 0) base else "$base#$n"
            key to item
        }
    }

    val keyedQueued = remember(q.queued) { buildKeyed("q", q.queued) }
    val keyedNextUp = remember(q.nextUp) { buildKeyed("n", q.nextUp) }

    var draggingIndex by remember { mutableIntStateOf(-1) }
    var dragOffsetY by remember { mutableFloatStateOf(0f) }
    val fallbackRowHeightPx = with(LocalDensity.current) { 64.dp.toPx() }
    var rowHeightPx by remember { mutableFloatStateOf(fallbackRowHeightPx) }

    fun animateAndRemoveSingle(key: String, item: SongPlayer.QueueItem) {
        if (key in removingKeys) return
        removingKeys = removingKeys + key
        scope.launch {
            delay(220L)
            SongPlayer.removeFromQueue(item)
            removingKeys = removingKeys - key
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(AppBackground)
            .statusBarsPadding(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp, 8.dp),
        ) {
            Icon(
                imageVector = Icons.Default.KeyboardArrowDown,
                contentDescription = stringResource(R.string.bottom_actions_close),
                tint = Color.White,
                modifier = Modifier
                    .size(28.dp)
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                    ) { navController.navigateUp() },
            )
            Spacer(modifier = Modifier.width(12.dp))
            Text(
                stringResource(R.string.action_queue_label),
                color = Color.White,
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.weight(1f),
            )
            if (hasUpcoming) {
                Text(
                    if (editMode) stringResource(R.string.done) else "Edit",
                    color = if (editMode) AppAccent else Color.White,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .clickable {
                            editMode = !editMode
                            if (!editMode) selectedKeys = emptySet()
                            draggingIndex = -1
                            dragOffsetY = 0f
                        }
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                )
            }
        }

        LazyColumn(
            contentPadding = PaddingValues(bottom = if (editMode) 16.dp else 32.dp),
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .then(if (editMode) Modifier else Modifier.navigationBarsPadding()),
        ) {
            q.current?.let {
                item(key = "now_playing_header_and_row") {
                    QueueHeader(stringResource(R.string.default_notification_channel_name))
                    QueueRow(song = it, highlight = true, onClick = {})
                }
            }
            if (keyedQueued.isNotEmpty()) {
                item(key = "queued_header") {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(start = 16.dp, end = 16.dp, top = 18.dp, bottom = 6.dp),
                    ) {
                        Text(
                            stringResource(R.string.next_in_queue),
                            color = Color.White,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.weight(1f),
                        )
                        if (!editMode) {
                            Text(
                                text = "Clear queue",
                                color = Color(0xFFB3B3B3),
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .clickable {
                                        Haptics.click()
                                        val allKeys = keyedQueued.map { it.first }.toSet()
                                        removingKeys = removingKeys + allKeys
                                        scope.launch {
                                            delay(220L)
                                            SongPlayer.clearQueue()
                                            removingKeys = removingKeys - allKeys
                                        }
                                    }
                                    .padding(horizontal = 10.dp, vertical = 4.dp),
                            )
                        }
                    }
                }
                itemsIndexed(keyedQueued, key = { _, pair -> pair.first }) { i, (k, item) ->
                    val latestItem by rememberUpdatedState(item)
                    val latestIndex by rememberUpdatedState(i)
                    val latestKeyedQueued by rememberUpdatedState(keyedQueued)
                    val isDragging = draggingIndex == i
                    val targetSlot = if (draggingIndex >= 0 && rowHeightPx > 0f) {
                        (draggingIndex + (dragOffsetY / rowHeightPx).roundToInt()).coerceIn(0, keyedQueued.lastIndex)
                    } else -1
                    val targetShiftY = if (draggingIndex >= 0 && !isDragging) {
                        when {
                            draggingIndex < targetSlot && i in (draggingIndex + 1)..targetSlot -> -rowHeightPx
                            draggingIndex > targetSlot && i in targetSlot until draggingIndex -> rowHeightPx
                            else -> 0f
                        }
                    } else 0f
                    val animatedShiftY by animateFloatAsState(
                        targetValue = targetShiftY,
                        animationSpec = spring(
                            dampingRatio = Spring.DampingRatioLowBouncy,
                            stiffness = Spring.StiffnessMediumLow,
                        ),
                        label = "queue_neighbor_shift",
                    )

                    val startDrag = {
                        Haptics.click()
                        draggingIndex = latestIndex
                        dragOffsetY = 0f
                    }
                    val updateDrag: (Float) -> Unit = { delta ->
                        if (draggingIndex == latestIndex) dragOffsetY += delta
                    }
                    val endDrag = {
                        val from = draggingIndex
                        val list = latestKeyedQueued
                        val deltaSlots = if (rowHeightPx > 0f) (dragOffsetY / rowHeightPx).roundToInt() else 0
                        val to = (from + deltaSlots).coerceIn(0, list.lastIndex)
                        draggingIndex = -1
                        dragOffsetY = 0f
                        if (from in list.indices && to in list.indices && from != to) {
                            SongPlayer.reorder(list[from].second, list[to].second, after = to > from)
                        }
                    }

                    val outerModifier = Modifier
                        .zIndex(if (isDragging) 10f else 0f)
                        .graphicsLayer {
                            translationY = if (isDragging) dragOffsetY else animatedShiftY
                        }
                        .then(if (isDragging) Modifier else Modifier.animateItem())
                        .onSizeChanged { if (it.height > 0 && k !in removingKeys) rowHeightPx = it.height.toFloat() }

                    Box(modifier = outerModifier) {
                        androidx.compose.animation.AnimatedVisibility(
                            visible = k !in removingKeys,
                            exit = shrinkVertically(animationSpec = tween(220), shrinkTowards = Alignment.Top) +
                                fadeOut(animationSpec = tween(160)),
                        ) {
                            if (editMode) {
                                QueueRow(
                                    song = item.song,
                                    highlight = false,
                                    selectable = true,
                                    selected = k in selectedKeys,
                                    onClick = { selectedKeys = if (k in selectedKeys) selectedKeys - k else selectedKeys + k },
                                )
                            } else {
                                SwipeRemove(
                                    enabled = draggingIndex < 0,
                                    onRemove = { animateAndRemoveSingle(k, latestItem) },
                                ) {
                                    QueueRow(
                                        song = item.song,
                                        highlight = false,
                                        isDragging = isDragging,
                                        showDragHandle = keyedQueued.size > 1,
                                        enableLongPressDrag = keyedQueued.size > 1,
                                        onDragStart = startDrag,
                                        onDragDelta = updateDrag,
                                        onDragEnd = endDrag,
                                        onClick = { SongPlayer.skipTo(latestItem) },
                                    )
                                }
                            }
                        }
                    }
                }
            }
            if (keyedNextUp.isNotEmpty()) {
                item(key = "next_up_header") { QueueHeader(stringResource(R.string.next_up)) }
                itemsIndexed(keyedNextUp, key = { _, pair -> pair.first }) { _, (k, item) ->
                    val latestItem by rememberUpdatedState(item)
                    Box(modifier = Modifier.animateItem()) {
                        androidx.compose.animation.AnimatedVisibility(
                            visible = k !in removingKeys,
                            exit = shrinkVertically(animationSpec = tween(220), shrinkTowards = Alignment.Top) +
                                fadeOut(animationSpec = tween(160)),
                        ) {
                            if (editMode) {
                                QueueRow(
                                    song = item.song,
                                    highlight = false,
                                    selectable = true,
                                    selected = k in selectedKeys,
                                    onClick = { selectedKeys = if (k in selectedKeys) selectedKeys - k else selectedKeys + k },
                                )
                            } else {
                                SwipeRemove(
                                    onRemove = { animateAndRemoveSingle(k, latestItem) },
                                ) {
                                    QueueRow(song = item.song, highlight = false, onClick = { SongPlayer.skipTo(latestItem) })
                                }
                            }
                        }
                    }
                }
            }
        }
        if (editMode) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color(0xFF1F1F1F))
                    .navigationBarsPadding()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
            ) {
                Icon(
                    imageVector = Icons.Default.Close,
                    contentDescription = stringResource(R.string.bottom_actions_close),
                    tint = Color.White,
                    modifier = Modifier
                        .size(24.dp)
                        .clickable {
                            selectedKeys = emptySet()
                            editMode = false
                        },
                )
                Spacer(Modifier.width(12.dp))
                Text(
                    text = if (selectedKeys.isEmpty()) "Select tracks" else "${selectedKeys.size} selected",
                    color = Color.White,
                    fontSize = 14.sp,
                    modifier = Modifier.weight(1f),
                )
                Text(
                    text = stringResource(R.string.aligned_curation_first_save_default_row_remove_action_description),
                    color = if (selectedKeys.isNotEmpty()) Color.White else Color.Gray,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(if (selectedKeys.isNotEmpty()) Color(0xFFB3261E) else Color(0xFF333333))
                        .clickable(enabled = selectedKeys.isNotEmpty()) {
                            val keysToRemove = selectedKeys.toSet()
                            val toRemove = buildList {
                                keyedQueued.forEach { (k, item) -> if (k in keysToRemove) add(item) }
                                keyedNextUp.forEach { (k, item) -> if (k in keysToRemove) add(item) }
                            }
                            selectedKeys = emptySet()
                            removingKeys = removingKeys + keysToRemove
                            scope.launch {
                                delay(220L)
                                toRemove.forEach { SongPlayer.removeFromQueue(it) }
                                removingKeys = removingKeys - keysToRemove
                                editMode = false
                            }
                        }
                        .padding(horizontal = 18.dp, vertical = 8.dp),
                )
            }
        }
    }
}

@Composable
private fun QueueHeader(text: String) {
    Text(
        text,
        color = Color.White,
        fontSize = 16.sp,
        fontWeight = FontWeight.Bold,
        modifier = Modifier.padding(16.dp, 18.dp, 16.dp, 6.dp),
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SwipeRemove(
    enabled: Boolean = true,
    onRemove: () -> Unit,
    content: @Composable () -> Unit,
) {
    val latestOnRemove by rememberUpdatedState(onRemove)
    val dismissState = rememberSwipeToDismissBoxState()
    var triggered by remember { mutableStateOf(false) }

    LaunchedEffect(dismissState.currentValue) {
        if (!triggered && dismissState.currentValue != SwipeToDismissBoxValue.Settled) {
            triggered = true
            Haptics.click()
            latestOnRemove()
        }
    }

    SwipeToDismissBox(
        state = dismissState,
        enableDismissFromStartToEnd = enabled,
        enableDismissFromEndToStart = enabled,
        backgroundContent = {
            val active = dismissState.targetValue != SwipeToDismissBoxValue.Settled
            val progress = dismissState.progress.coerceIn(0f, 1f)
            val bgColor by animateColorAsState(
                targetValue = if (active) Color(0xFFB3261E) else Color(0xFF7A1F1F).copy(alpha = 0.25f + 0.75f * progress),
                animationSpec = tween(140),
                label = "swipe_remove_bg",
            )
            val iconScale by animateFloatAsState(
                targetValue = if (active) 1.15f else 0.75f + 0.25f * progress,
                animationSpec = spring(stiffness = Spring.StiffnessMedium),
                label = "swipe_remove_icon_scale",
            )
            val align = if (dismissState.dismissDirection == SwipeToDismissBoxValue.StartToEnd) {
                Alignment.CenterStart
            } else {
                Alignment.CenterEnd
            }
            Box(
                contentAlignment = align,
                modifier = Modifier
                    .fillMaxSize()
                    .background(bgColor)
                    .padding(horizontal = 24.dp),
            ) {
                Icon(
                    Icons.Default.Delete,
                    contentDescription = stringResource(R.string.aligned_curation_first_save_default_row_remove_action_description),
                    tint = Color.White,
                    modifier = Modifier.graphicsLayer {
                        scaleX = iconScale
                        scaleY = iconScale
                    },
                )
            }
        },
        content = { content() },
    )
}

@OptIn(ExperimentalGlideComposeApi::class)
@Composable
private fun QueueRow(
    song: com.music.spotui.data.entity.SongsModel,
    highlight: Boolean,
    onClick: () -> Unit,
    selectable: Boolean = false,
    selected: Boolean = false,
    isDragging: Boolean = false,
    showDragHandle: Boolean = false,
    enableLongPressDrag: Boolean = false,
    onDragStart: () -> Unit = {},
    onDragEnd: () -> Unit = {},
    onDragDelta: (Float) -> Unit = {},
) {
    val latestDragStart by rememberUpdatedState(onDragStart)
    val latestDragDelta by rememberUpdatedState(onDragDelta)
    val latestDragEnd by rememberUpdatedState(onDragEnd)

    val scale by animateFloatAsState(
        targetValue = if (isDragging) 1.03f else 1f,
        animationSpec = spring(stiffness = Spring.StiffnessMedium),
        label = "queue_drag_scale",
    )
    val elevation by animateDpAsState(
        targetValue = if (isDragging) 8.dp else 0.dp,
        animationSpec = tween(120),
        label = "queue_drag_elevation",
    )
    val rowBg by animateColorAsState(
        targetValue = if (isDragging) Color(0xFF26262E) else AppBackground,
        animationSpec = tween(120),
        label = "queue_drag_bg",
    )

    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Start,
        modifier = Modifier
            .fillMaxWidth()
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
            }
            .shadow(elevation, RoundedCornerShape(8.dp))
            .background(rowBg)
            .then(
                if (enableLongPressDrag) {
                    Modifier.pointerInput(Unit) {
                        detectDragGesturesAfterLongPress(
                            onDragStart = { latestDragStart() },
                            onDragEnd = { latestDragEnd() },
                            onDragCancel = { latestDragEnd() },
                            onDrag = { change, dragAmount ->
                                change.consume()
                                latestDragDelta(dragAmount.y)
                            },
                        )
                    }
                } else Modifier,
            )
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
            ) { onClick() }
            .padding(16.dp, 8.dp),
    ) {
        if (selectable) {
            Icon(
                imageVector = if (selected) Icons.Default.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
                contentDescription = null,
                tint = if (selected) AppAccent else Color.Gray,
                modifier = Modifier.padding(end = 12.dp).size(22.dp),
            )
        }
        GlideImage(
            transition = CrossFade,
            modifier = Modifier
                .size(48.dp)
                .clip(RoundedCornerShape(4.dp)),
            model = song.coverUri,
            contentScale = ContentScale.Crop,
            loading = placeholder(R.drawable.placeholder),
            failure = placeholder(R.drawable.placeholder),
            contentDescription = "",
        )
        Spacer(modifier = Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = song.title,
                color = if (highlight) Color(AppPalette.toArgb()) else Color.White,
                fontSize = 16.sp,
                fontWeight = FontWeight.Medium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = song.singer,
                color = Color.Gray,
                fontSize = 13.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        if (showDragHandle) {
            Icon(
                imageVector = Icons.Default.Menu,
                contentDescription = "Reorder",
                tint = if (isDragging) Color.White else Color(0xFF777777),
                modifier = Modifier
                    .padding(start = 8.dp)
                    .size(28.dp)
                    .pointerInput(Unit) {
                        detectDragGestures(
                            onDragStart = { latestDragStart() },
                            onDragEnd = { latestDragEnd() },
                            onDragCancel = { latestDragEnd() },
                            onDrag = { change, dragAmount ->
                                change.consume()
                                latestDragDelta(dragAmount.y)
                            },
                        )
                    },
            )
        }
    }
}
