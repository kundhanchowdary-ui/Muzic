package com.music.spotui.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import app.myspoti.engine.BuildConfig
import app.myspoti.engine.R
import kotlinx.coroutines.launch
import com.music.spotui.data.api.ProfileCache
import com.music.spotui.ui.components.AboutSheet
import com.music.spotui.ui.components.DownloadQualityPicker
import com.music.spotui.ui.components.StreamingQualityPicker
import com.music.spotui.ui.theme.AppAccent
import com.music.spotui.ui.theme.AppBackground

private enum class SettingsCategory(val title: String) {
    ACCOUNT("Account"),
    CONTENT_DISPLAY("Content and display"),
    PLAYBACK("Playback"),
    DATA_OFFLINE("Data-saving and offline"),
    MEDIA_QUALITY("Media quality"),
    ABOUT_SUPPORT("About and support"),
}

private data class SettingsSearchEntry(
    val title: String,
    val subtitle: String,
    val keywords: String,
    val category: SettingsCategory? = null,
    val isLogout: Boolean = false,
)

private val SETTINGS_SEARCH_ENTRIES = listOf(
    SettingsSearchEntry("Account", "Username, plan, manage account", "account profile plan subscription username manage", SettingsCategory.ACCOUNT),
    SettingsSearchEntry("Log out", "Sign out of your Spotify account", "logout log out sign out exit account", isLogout = true),
    SettingsSearchEntry("AMOLED black theme", "Pure black background for OLED displays", "amoled black dark theme oled background", SettingsCategory.CONTENT_DISPLAY),
    SettingsSearchEntry("Canvas", "Looping visual clips on Now Playing", "canvas video visual loop", SettingsCategory.CONTENT_DISPLAY),
    SettingsSearchEntry("Solid navigation bar", "Disable translucent bottom bar", "solid navigation bar nav bar translucent", SettingsCategory.CONTENT_DISPLAY),
    SettingsSearchEntry("Lyrics under cover art", "Animated lyric line and font size", "lyrics cover art font size sub-cover", SettingsCategory.CONTENT_DISPLAY),
    SettingsSearchEntry("Spicy Lyrics", "Word-level synced lyrics, romanization, background", "spicy lyrics word sync romanization translation blur offset api key", SettingsCategory.CONTENT_DISPLAY),
    SettingsSearchEntry("Accent color", "Choose app accent color", "accent color colour green blue purple pink orange theme", SettingsCategory.CONTENT_DISPLAY),
    SettingsSearchEntry("Screen rotation", "Portrait, automatic, or landscape", "orientation rotation portrait landscape auto", SettingsCategory.CONTENT_DISPLAY),
    SettingsSearchEntry("App language", "Choose interface language", "language locale translation", SettingsCategory.CONTENT_DISPLAY),
    SettingsSearchEntry("Autoplay", "Keep playing similar tracks when music ends", "autoplay similar songs", SettingsCategory.PLAYBACK),
    SettingsSearchEntry("Crossfade", "Fade length at the end of songs", "crossfade fade seconds transition", SettingsCategory.PLAYBACK),
    SettingsSearchEntry("Equalizer & Audio Effects", "5-band EQ, presets, bass boost, system equalizer", "equalizer eq bass boost preset audio effects sound", SettingsCategory.PLAYBACK),
    SettingsSearchEntry("Volume normalization", "Keep quiet tracks closer to normal loudness", "volume normalization loudness gain", SettingsCategory.PLAYBACK),
    SettingsSearchEntry("Mono audio & balance", "Combine stereo to mono and adjust L/R balance", "mono audio balance left right stereo accessibility", SettingsCategory.PLAYBACK),
    SettingsSearchEntry("Skip silence", "Skip dead air in podcasts and local audio", "skip trim silence podcast local", SettingsCategory.PLAYBACK),
    SettingsSearchEntry("Playback caching & preloading", "Preload upcoming tracks and cache cap", "cache caching preload preloading buffer clear cache", SettingsCategory.PLAYBACK),
    SettingsSearchEntry("Data Saver", "Reduce data usage when streaming", "data saver bandwidth mobile cellular", SettingsCategory.DATA_OFFLINE),
    SettingsSearchEntry("Energy Saver", "Reduce battery and visual effects", "energy saver battery power", SettingsCategory.DATA_OFFLINE),
    SettingsSearchEntry("Background playback", "Disable battery optimization for reliable playback", "background playback battery optimization exempt screen off", SettingsCategory.DATA_OFFLINE),
    SettingsSearchEntry("Hide Downloaded playlist", "Hide Downloaded songs from Your Library", "hide downloaded playlist library", SettingsCategory.DATA_OFFLINE),
    SettingsSearchEntry("Import / Export playlists", "Exportify CSV import, CSV / M3U / JSON export", "import export playlist csv exportify m3u json", SettingsCategory.DATA_OFFLINE),
    SettingsSearchEntry("Remove all downloads", "Delete offline downloaded tracks", "remove delete downloads offline storage", SettingsCategory.DATA_OFFLINE),
    SettingsSearchEntry("Streaming quality", "Audio quality when streaming", "streaming audio quality bitrate wifi cellular", SettingsCategory.MEDIA_QUALITY),
    SettingsSearchEntry("Download quality", "Audio quality for offline downloads", "download quality lossless flac bitrate", SettingsCategory.MEDIA_QUALITY),
    SettingsSearchEntry("Check for updates", "Auto update check and manual check", "update updates version release", SettingsCategory.ABOUT_SUPPORT),
    SettingsSearchEntry("Restart player engine", "Rebuild stuck Web Player engine", "restart player engine stuck fix", SettingsCategory.ABOUT_SUPPORT),
    SettingsSearchEntry("Automatic player restart", "Auto-recover when playback hangs", "auto restart automatic recovery attempts", SettingsCategory.ABOUT_SUPPORT),
    SettingsSearchEntry("Export diagnostic report", "Share engine logbook for bug reports", "diagnostic report export log logbook bug", SettingsCategory.ABOUT_SUPPORT),
    SettingsSearchEntry("Backup / Restore settings", "Save or load Spotifusion preferences as JSON", "backup restore settings export import json preferences", SettingsCategory.ABOUT_SUPPORT),
    SettingsSearchEntry("Developer Mode", "Live player diagnostics, errors, and console", "developer mode debug logs errors console diagnostics", SettingsCategory.ABOUT_SUPPORT),
    SettingsSearchEntry("About Spotifusion", "Version, GitHub, and support links", "about spotifusion version github kofi donate", SettingsCategory.ABOUT_SUPPORT),
)

/**
 * Settings screen styled after official Spotify's categorized Settings UI,
 * exposing only real, working Spotifusion settings.
 */
@Composable
fun SettingsScreen(navController: NavController) {
    val energy by app.myspoti.power.EnergySettings.state.collectAsStateWithLifecycle()
    val ctx = androidx.compose.ui.platform.LocalContext.current
    LaunchedEffect(Unit) { ProfileCache.ensure(ctx) }

    var activeCategory by remember { mutableStateOf<SettingsCategory?>(null) }
    var searchOpen by remember { mutableStateOf(false) }
    var searchQuery by remember { mutableStateOf("") }
    var showAbout by remember { mutableStateOf(false) }
    var askLogoutFromSearch by remember { mutableStateOf(false) }
    val searchFocusRequester = remember { FocusRequester() }

    if (showAbout) AboutSheet(onDismiss = { showAbout = false })
    if (askLogoutFromSearch) LogoutConfirmDialog(
        onDismiss = { askLogoutFromSearch = false },
        onConfirm = {
            askLogoutFromSearch = false
            com.music.spotui.di.SessionActions.logout(ctx)
        },
    )

    LaunchedEffect(searchOpen) {
        if (searchOpen) runCatching { searchFocusRequester.requestFocus() }
    }

    BackHandler(enabled = activeCategory != null || searchOpen) {
        when {
            searchOpen -> { searchOpen = false; searchQuery = "" }
            activeCategory != null -> activeCategory = null
        }
    }

    Column(Modifier.fillMaxSize().background(AppBackground)) {
        // ── Top App Bar (matches official Spotify Settings header) ──
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(Color(0xFF1E1E1E))
                .statusBarsPadding()
                .height(56.dp)
                .padding(horizontal = 4.dp),
        ) {
            if (searchOpen && activeCategory == null) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxSize(),
                ) {
                    IconButton(onClick = { searchOpen = false; searchQuery = "" }) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.accessibility_navigate_back), tint = Color.White)
                    }
                    BasicTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        singleLine = true,
                        textStyle = TextStyle(color = Color.White, fontSize = 16.sp),
                        cursorBrush = SolidColor(AppAccent),
                        modifier = Modifier
                            .weight(1f)
                            .focusRequester(searchFocusRequester),
                        decorationBox = { inner ->
                            Box(contentAlignment = Alignment.CenterStart) {
                                if (searchQuery.isEmpty()) {
                                    Text("Search settings", color = Color(0xFFB3B3B3), fontSize = 16.sp)
                                }
                                inner()
                            }
                        },
                    )
                    if (searchQuery.isNotEmpty()) {
                        IconButton(onClick = { searchQuery = "" }) {
                            Icon(Icons.Default.Close, contentDescription = "Clear", tint = Color.White)
                        }
                    }
                }
            } else {
                IconButton(
                    onClick = {
                        if (activeCategory != null) activeCategory = null
                        else navController.popBackStack()
                    },
                    modifier = Modifier.align(Alignment.CenterStart),
                ) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.accessibility_navigate_back), tint = Color.White)
                }
                Text(
                    text = activeCategory?.title ?: stringResource(R.string.settings_title),
                    color = Color.White,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier
                        .align(Alignment.Center)
                        .padding(horizontal = 56.dp),
                )
                if (activeCategory == null) {
                    IconButton(
                        onClick = { searchOpen = true },
                        modifier = Modifier.align(Alignment.CenterEnd),
                    ) {
                        Icon(Icons.Default.Search, contentDescription = "Search settings", tint = Color.White, modifier = Modifier.size(24.dp))
                    }
                }
            }
        }

        // ── Body: Search Results, Main Categorized List, or Category Subpage ──
        if (searchOpen && activeCategory == null && searchQuery.isNotBlank()) {
            val q = searchQuery.trim()
            val matches = remember(q) {
                SETTINGS_SEARCH_ENTRIES.filter {
                    it.title.contains(q, ignoreCase = true) ||
                        it.subtitle.contains(q, ignoreCase = true) ||
                        it.keywords.contains(q, ignoreCase = true) ||
                        (it.category?.title?.contains(q, ignoreCase = true) == true)
                }
            }
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .navigationBarsPadding(),
            ) {
                if (matches.isEmpty()) {
                    Text(
                        text = "No matching settings found.",
                        color = Color(0xFFB3B3B3),
                        fontSize = 14.sp,
                        modifier = Modifier.padding(horizontal = 20.dp, vertical = 24.dp),
                    )
                } else {
                    matches.forEach { entry ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    searchOpen = false
                                    searchQuery = ""
                                    if (entry.isLogout) askLogoutFromSearch = true
                                    else activeCategory = entry.category
                                }
                                .padding(horizontal = 20.dp, vertical = 14.dp),
                        ) {
                            Text(entry.title, color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Medium)
                            Text(
                                text = entry.category?.title ?: entry.subtitle,
                                color = Color(0xFFB3B3B3),
                                fontSize = 13.sp,
                                modifier = Modifier.padding(top = 2.dp),
                            )
                        }
                    }
                }
                Spacer(Modifier.height(104.dp))
            }
        } else {
            AnimatedContent(
                targetState = activeCategory,
                transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(140)) },
                label = "settings_category_transition",
                modifier = Modifier.fillMaxWidth().weight(1f),
            ) { category ->
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .navigationBarsPadding(),
                ) {
                    when (category) {
                        null -> SettingsRootContent(
                            energy = energy,
                            onSelectCategory = { activeCategory = it },
                        )
                        SettingsCategory.ACCOUNT -> AccountCategoryContent()
                        SettingsCategory.CONTENT_DISPLAY -> ContentDisplayCategoryContent(energy = energy)
                        SettingsCategory.PLAYBACK -> PlaybackCategoryContent()
                        SettingsCategory.DATA_OFFLINE -> DataOfflineCategoryContent(energy = energy)
                        SettingsCategory.MEDIA_QUALITY -> MediaQualityCategoryContent()
                        SettingsCategory.ABOUT_SUPPORT -> AboutSupportCategoryContent(onOpenAbout = { showAbout = true })
                    }
                    Spacer(Modifier.height(104.dp))
                }
            }
        }
    }
}

@Composable
private fun SettingsRootContent(
    energy: app.myspoti.power.EnergyState,
    onSelectCategory: (SettingsCategory) -> Unit,
) {
    val dataSaverOn = com.music.spotui.data.DataSaver.enabled
    val energySaverOn = energy.manualSaver
    val amoledOn = energy.blackPreference
    val accountName = ProfileCache.name?.takeIf { it.isNotBlank() } ?: "Spotify account"

    // ── Top 3 Quick-Toggle Cards (matches official Spotify top cards) ──
    Row(
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 12.dp),
    ) {
        SettingsQuickToggleCard(
            title = "Data Saver",
            active = dataSaverOn,
            onClick = { com.music.spotui.data.DataSaver.set(!dataSaverOn) },
            icon = { tint -> SettingsDataSaverIcon(tint, Modifier.size(24.dp)) },
            modifier = Modifier.weight(1f),
        )
        SettingsQuickToggleCard(
            title = "Energy Saver",
            active = energySaverOn,
            onClick = { app.myspoti.power.EnergySettings.setSaver(!energySaverOn) },
            icon = { tint -> SettingsEnergySaverIcon(tint, Modifier.size(24.dp)) },
            modifier = Modifier.weight(1f),
        )
        SettingsQuickToggleCard(
            title = "AMOLED Black",
            active = amoledOn,
            onClick = { app.myspoti.power.EnergySettings.setBlackBackground(!amoledOn) },
            icon = { tint -> SettingsAmoledIcon(tint, Modifier.size(24.dp)) },
            modifier = Modifier.weight(1f),
        )
    }

    // ── Category List (only real available Spotifusion settings) ──
    SettingsCategoryRow(
        title = SettingsCategory.ACCOUNT.title,
        subtitle = "$accountName • ${ProfileCache.plan}",
        icon = { SettingsAccountIcon(Modifier.size(26.dp)) },
        onClick = { onSelectCategory(SettingsCategory.ACCOUNT) },
    )
    SettingsCategoryRow(
        title = SettingsCategory.CONTENT_DISPLAY.title,
        subtitle = "Canvas • Lyrics • Theme • Language",
        icon = { SettingsMusicNoteIcon(Modifier.size(26.dp)) },
        onClick = { onSelectCategory(SettingsCategory.CONTENT_DISPLAY) },
    )
    SettingsCategoryRow(
        title = SettingsCategory.PLAYBACK.title,
        subtitle = "Autoplay • Crossfade • Preloading",
        icon = { SettingsSpeakerIcon(Modifier.size(26.dp)) },
        onClick = { onSelectCategory(SettingsCategory.PLAYBACK) },
    )
    SettingsCategoryRow(
        title = SettingsCategory.DATA_OFFLINE.title,
        subtitle = "Data Saver • Energy Saver • Downloads",
        icon = { SettingsDownloadCircleIcon(Modifier.size(26.dp)) },
        onClick = { onSelectCategory(SettingsCategory.DATA_OFFLINE) },
    )
    SettingsCategoryRow(
        title = SettingsCategory.MEDIA_QUALITY.title,
        subtitle = "Streaming quality • Download quality",
        icon = { SettingsEqualizerIcon(Modifier.size(26.dp)) },
        onClick = { onSelectCategory(SettingsCategory.MEDIA_QUALITY) },
    )
    SettingsCategoryRow(
        title = SettingsCategory.ABOUT_SUPPORT.title,
        subtitle = "Updates • Player recovery • Developer mode",
        icon = { SettingsInfoCircleIcon(Modifier.size(26.dp)) },
        onClick = { onSelectCategory(SettingsCategory.ABOUT_SUPPORT) },
    )

    Spacer(Modifier.height(28.dp))
    LogoutButton()
}

@Composable
private fun SettingsQuickToggleCard(
    title: String,
    active: Boolean,
    onClick: () -> Unit,
    icon: @Composable (Color) -> Unit,
    modifier: Modifier = Modifier,
) {
    val activeColor = if (active) AppAccent else Color.White
    val statusColor = if (active) AppAccent else Color(0xFFB3B3B3)
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(Color(0xFF282828))
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 14.dp),
    ) {
        icon(activeColor)
        Spacer(Modifier.height(8.dp))
        Text(
            text = title,
            color = activeColor,
            fontSize = 12.5.sp,
            fontWeight = FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(2.dp))
        Text(
            text = if (active) "On" else "Off",
            color = statusColor,
            fontSize = 12.sp,
            maxLines = 1,
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun SettingsCategoryRow(
    title: String,
    subtitle: String,
    icon: @Composable () -> Unit,
    onClick: () -> Unit,
    trailing: (@Composable () -> Unit)? = null,
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 20.dp, vertical = 15.dp),
    ) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier.size(26.dp),
        ) { icon() }
        Spacer(Modifier.width(18.dp))
        Column(Modifier.weight(1f)) {
            Text(
                text = title,
                color = Color.White,
                fontSize = 16.5.sp,
                fontWeight = FontWeight.Medium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.height(2.dp))
            Text(
                text = subtitle,
                color = Color(0xFFB3B3B3),
                fontSize = 13.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        if (trailing != null) {
            Spacer(Modifier.width(12.dp))
            trailing()
        }
    }
}

@Composable
private fun AccountCategoryContent() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val accountName = ProfileCache.name?.takeIf { it.isNotBlank() } ?: "Spotify account"
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 18.dp)) {
        Text("Username", color = Color(0xFFB3B3B3), fontSize = 12.sp)
        Text(accountName, color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Medium, modifier = Modifier.padding(top = 2.dp))
        Spacer(Modifier.height(16.dp))
        Text("Plan", color = Color(0xFFB3B3B3), fontSize = 12.sp)
        Text(ProfileCache.plan, color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Medium, modifier = Modifier.padding(top = 2.dp))
    }
    Divider()
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .fillMaxWidth()
            .clickable { AccountBrowser.open(ctx, AccountBrowser.ACCOUNT_URL) }
            .padding(horizontal = 20.dp, vertical = 16.dp),
    ) {
        Column(Modifier.weight(1f)) {
            Text("Manage account on Spotify", color = Color.White, fontSize = 16.sp)
            Text("Opens your Spotify account page", color = Color(0xFFB3B3B3), fontSize = 12.sp)
        }
        Spacer(Modifier.width(12.dp))
        SettingsExternalLinkIcon(Modifier.size(20.dp))
    }
    Divider()
    Spacer(Modifier.height(28.dp))
    LogoutButton()
}

@Composable
private fun ContentDisplayCategoryContent(energy: app.myspoti.power.EnergyState) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    Section(R.string.settings_section_display)
    OptionRow(
        label = stringResource(R.string.settings_amoled_theme),
        detail = stringResource(R.string.settings_amoled_theme_subtitle),
        checked = energy.blackPreference,
        onChecked = app.myspoti.power.EnergySettings::setBlackBackground,
    )
    OptionRow(
        label = stringResource(R.string.settings_item_canvas_title),
        detail = stringResource(if (energy.policy.saverEnabled) R.string.energy_saver_summary else R.string.video_settings_canvas_subtitle),
        checked = energy.canvasEnabled && !energy.policy.saverEnabled,
        enabled = !energy.policy.saverEnabled,
        onChecked = app.myspoti.power.EnergySettings::setCanvasEnabled,
    )
    OptionRow(
        label = stringResource(R.string.settings_solid_nav_title),
        detail = stringResource(R.string.settings_solid_nav_detail),
        checked = com.music.spotui.data.preferences.SolidNavBar.on,
        onChecked = { com.music.spotui.data.preferences.SolidNavBar.set(ctx, it) },
    )
    OptionRow(
        label = "Lyrics under cover art",
        detail = "Show animated current lyric line beneath the album cover on the Now Playing screen",
        checked = com.music.spotui.data.preferences.LyricsUnderCoverPref.on,
        onChecked = { com.music.spotui.data.preferences.LyricsUnderCoverPref.set(ctx, it) },
    )
    if (com.music.spotui.data.preferences.LyricsUnderCoverPref.on) {
        val currentSize = com.music.spotui.data.preferences.LyricsUnderCoverPref.fontSizeSp
        val sizeOptions = listOf(13 to "Small", 16 to "Normal", 19 to "Large", 22 to "Extra Large")
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 8.dp),
        ) {
            Text(
                text = "Sub-cover lyrics font size",
                color = Color.White,
                fontSize = 15.sp,
            )
            Text(
                text = "Adjust text size for the lyric line displayed beneath the album cover",
                color = Color(0xFFB3B3B3),
                fontSize = 12.sp,
                modifier = Modifier.padding(top = 2.dp, bottom = 8.dp),
            )
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                sizeOptions.forEach { (spVal, label) ->
                    val selected = currentSize == spVal
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(if (selected) AppAccent else Color(0xFF282828))
                            .clickable { com.music.spotui.data.preferences.LyricsUnderCoverPref.setFontSize(ctx, spVal) }
                            .padding(horizontal = 12.dp, vertical = 6.dp),
                    ) {
                        Text(
                            text = label,
                            color = if (selected) Color.Black else Color.White,
                            fontSize = 12.sp,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        )
                    }
                }
            }
        }
    }
    Divider()
    SpicyLyricsSection()
    AccentRow()
    OrientationRow()
    LanguageRow()
}

@Composable
private fun PlaybackCategoryContent() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    Section(R.string.settings_section_playback)
    OptionRow(
        label = stringResource(R.string.settings_autoplay_title),
        detail = stringResource(R.string.settings_autoplay_detail),
        checked = com.music.spotui.data.preferences.AutoplayPref.on,
        onChecked = { com.music.spotui.data.preferences.AutoplayPref.set(ctx, it) },
    )
    CrossfadeRow()
    Divider()
    AudioEffectsSection()
    Divider()
    PlaybackCachingSection()
}

@Composable
private fun DataOfflineCategoryContent(energy: app.myspoti.power.EnergyState) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    var showPortabilitySheet by remember { mutableStateOf(false) }
    if (showPortabilitySheet) {
        com.music.spotui.ui.components.PlaylistPortabilitySheet(onDismiss = { showPortabilitySheet = false })
    }
    Section(R.string.settings_section_data)
    OptionRow(
        label = stringResource(R.string.data_saver_title),
        detail = stringResource(R.string.data_saver_summary),
        checked = com.music.spotui.data.DataSaver.enabled,
        onChecked = com.music.spotui.data.DataSaver::set,
    )
    OptionRow(
        label = stringResource(R.string.energy_saver_title),
        detail = stringResource(R.string.energy_saver_summary),
        checked = energy.manualSaver,
        onChecked = app.myspoti.power.EnergySettings::setSaver,
    )
    // Battery optimization off = music and Connect keep going with the screen off.
    var exempt by remember { mutableStateOf(app.myspoti.power.BatteryExemption.isExempt(ctx)) }
    androidx.lifecycle.compose.LifecycleEventEffect(androidx.lifecycle.Lifecycle.Event.ON_RESUME) {
        exempt = app.myspoti.power.BatteryExemption.isExempt(ctx)
    }
    OptionRow(
        label = stringResource(R.string.background_playback_title),
        detail = stringResource(if (exempt) R.string.background_playback_on else R.string.background_playback_off),
        checked = exempt,
        onChecked = {
            if (exempt) ctx.startActivity(android.content.Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            else app.myspoti.power.BatteryExemption.request(ctx)
        },
    )
    Divider()
    Section(R.string.settings_section_downloads)
    OptionRow(
        label = "Hide Downloaded playlist",
        detail = "Hide the Downloaded songs playlist from Your Library",
        checked = com.music.spotui.data.preferences.HideDownloadedPlaylistPref.on,
        onChecked = { com.music.spotui.data.preferences.HideDownloadedPlaylistPref.set(ctx, it) },
    )
    Column(
        Modifier.fillMaxWidth().clickable { showPortabilitySheet = true }.padding(horizontal = 20.dp, vertical = 10.dp),
    ) {
        Text("Import / Export playlists", color = Color.White, fontSize = 16.sp)
        Text("Import Exportify CSV playlists or export as CSV, M3U, or JSON", color = Color(0xFFB3B3B3), fontSize = 12.sp)
    }
    if (com.music.spotui.data.offline.OfflineStore.tracks.isNotEmpty()) RemoveDownloadsRow()
}

@Composable
private fun MediaQualityCategoryContent() {
    Section(R.string.settings_section_playback)
    StreamingQualityPicker()
    Divider()
    Section(R.string.settings_section_downloads)
    DownloadQualityPicker()
}

@Composable
private fun AboutSupportCategoryContent(onOpenAbout: () -> Unit) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    Section(R.string.settings_section_app)
    OptionRow(
        label = stringResource(R.string.settings_auto_update_title),
        detail = stringResource(R.string.settings_auto_update_detail),
        checked = com.music.spotui.data.preferences.AutoUpdateCheckPref.on,
        onChecked = { com.music.spotui.data.preferences.AutoUpdateCheckPref.set(ctx, it) },
    )
    CheckUpdateRow()
    Column(
        Modifier.fillMaxWidth().clickable {
            scope.launch {
                android.widget.Toast.makeText(ctx, "Restarting player engine…", android.widget.Toast.LENGTH_SHORT).show()
                com.music.spotui.di.SongPlayer.restartPlayerEngine()
                android.widget.Toast.makeText(ctx, "Player engine restarted", android.widget.Toast.LENGTH_SHORT).show()
            }
        }.padding(horizontal = 20.dp, vertical = 10.dp),
    ) {
        Text(stringResource(R.string.restart_player_title), color = Color.White, fontSize = 16.sp)
        Text(stringResource(R.string.restart_player_detail), color = Color(0xFFB3B3B3), fontSize = 12.sp)
    }
    Column(
        Modifier.fillMaxWidth().clickable {
            val file = runCatching { app.myspoti.host.android.Logbook.export(ctx) }.getOrNull()
            if (file != null) shareDiagnosticReport(ctx, file)
            else android.widget.Toast.makeText(ctx, ctx.getString(R.string.diagnostic_export_failed), android.widget.Toast.LENGTH_SHORT).show()
        }.padding(horizontal = 20.dp, vertical = 10.dp),
    ) {
        Text(stringResource(R.string.diagnostic_export_title), color = Color.White, fontSize = 16.sp)
        Text(stringResource(R.string.diagnostic_export_detail), color = Color(0xFFB3B3B3), fontSize = 12.sp)
    }
    Column(
        Modifier.fillMaxWidth().clickable(onClick = onOpenAbout).padding(horizontal = 20.dp, vertical = 10.dp),
    ) {
        Text("About Spotifusion", color = Color.White, fontSize = 16.sp)
        Text("Version ${BuildConfig.VERSION_NAME} • GitHub & Ko-fi", color = Color(0xFFB3B3B3), fontSize = 12.sp)
    }
    Divider()
    SettingsBackupSection()
    Divider()
    AutoRestartPlayerSection()
    DeveloperModeSection()
}

// ── Crisp Spotify-style outline vector icons for Settings ──

@Composable
private fun SettingsDataSaverIcon(tint: Color, modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val barW = w * 0.14f
        val base = h * 0.78f
        drawRect(tint, topLeft = Offset(w * 0.18f, h * 0.44f), size = Size(barW, base - h * 0.44f))
        drawRect(tint, topLeft = Offset(w * 0.43f, h * 0.22f), size = Size(barW, base - h * 0.22f))
        drawRect(tint, topLeft = Offset(w * 0.68f, h * 0.56f), size = Size(barW, base - h * 0.56f))
        drawLine(tint, Offset(w * 0.12f, base), Offset(w * 0.88f, base), strokeWidth = h * 0.08f, cap = StrokeCap.Round)
    }
}

@Composable
private fun SettingsEnergySaverIcon(tint: Color, modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val bolt = Path().apply {
            moveTo(w * 0.56f, h * 0.12f)
            lineTo(w * 0.24f, h * 0.54f)
            lineTo(w * 0.48f, h * 0.54f)
            lineTo(w * 0.42f, h * 0.88f)
            lineTo(w * 0.76f, h * 0.44f)
            lineTo(w * 0.52f, h * 0.44f)
            close()
        }
        drawPath(bolt, tint, style = Stroke(width = w * 0.08f, join = StrokeJoin.Round))
    }
}

@Composable
private fun SettingsAmoledIcon(tint: Color, modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val sw = w * 0.08f
        val moon = Path().apply {
            moveTo(w * 0.66f, h * 0.18f)
            cubicTo(w * 0.34f, h * 0.18f, w * 0.18f, h * 0.44f, w * 0.26f, h * 0.68f)
            cubicTo(w * 0.35f, h * 0.88f, w * 0.62f, h * 0.90f, w * 0.78f, h * 0.74f)
            cubicTo(w * 0.56f, h * 0.76f, w * 0.42f, h * 0.60f, w * 0.44f, h * 0.40f)
            cubicTo(w * 0.46f, h * 0.28f, w * 0.54f, h * 0.21f, w * 0.66f, h * 0.18f)
            close()
        }
        drawPath(moon, tint, style = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
}

@Composable
private fun SettingsAccountIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val sw = size.minDimension * 0.075f
        val r = size.minDimension * 0.42f
        drawCircle(Color.White, radius = r, style = Stroke(width = sw))
        drawCircle(Color.White, radius = size.minDimension * 0.14f, center = Offset(center.x, center.y - size.minDimension * 0.11f), style = Stroke(width = sw))
        val shoulders = Path().apply {
            moveTo(center.x - size.minDimension * 0.24f, center.y + size.minDimension * 0.30f)
            quadraticTo(center.x, center.y + size.minDimension * 0.04f, center.x + size.minDimension * 0.24f, center.y + size.minDimension * 0.30f)
        }
        drawPath(shoulders, Color.White, style = Stroke(width = sw, cap = StrokeCap.Round))
    }
}

@Composable
private fun SettingsMusicNoteIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val sw = size.minDimension * 0.078f
        drawCircle(Color.White, radius = w * 0.15f, center = Offset(w * 0.38f, h * 0.70f), style = Stroke(width = sw))
        val stem = Path().apply {
            moveTo(w * 0.53f, h * 0.70f)
            lineTo(w * 0.53f, h * 0.18f)
            lineTo(w * 0.76f, h * 0.28f)
        }
        drawPath(stem, Color.White, style = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
}

@Composable
private fun SettingsSpeakerIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val sw = size.minDimension * 0.075f
        val body = Path().apply {
            moveTo(w * 0.20f, h * 0.38f)
            lineTo(w * 0.38f, h * 0.38f)
            lineTo(w * 0.64f, h * 0.18f)
            lineTo(w * 0.64f, h * 0.82f)
            lineTo(w * 0.38f, h * 0.62f)
            lineTo(w * 0.20f, h * 0.62f)
            close()
        }
        drawPath(body, Color.White, style = Stroke(width = sw, join = StrokeJoin.Round))
        drawArc(
            Color.White,
            startAngle = -50f,
            sweepAngle = 100f,
            useCenter = false,
            topLeft = Offset(w * 0.54f, h * 0.28f),
            size = Size(w * 0.28f, h * 0.44f),
            style = Stroke(width = sw, cap = StrokeCap.Round),
        )
    }
}

@Composable
private fun SettingsDownloadCircleIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val sw = size.minDimension * 0.075f
        drawCircle(Color.White, radius = size.minDimension * 0.42f, style = Stroke(width = sw))
        drawLine(Color.White, Offset(center.x, size.height * 0.28f), Offset(center.x, size.height * 0.68f), strokeWidth = sw, cap = StrokeCap.Round)
        val chevron = Path().apply {
            moveTo(size.width * 0.35f, size.height * 0.53f)
            lineTo(center.x, size.height * 0.69f)
            lineTo(size.width * 0.65f, size.height * 0.53f)
        }
        drawPath(chevron, Color.White, style = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
}

@Composable
private fun SettingsEqualizerIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val barW = w * 0.14f
        val bottom = h * 0.80f
        drawRoundRect(Color.White, Offset(w * 0.18f, h * 0.42f), Size(barW, bottom - h * 0.42f), CornerRadius(barW * 0.25f))
        drawRoundRect(Color.White, Offset(w * 0.43f, h * 0.20f), Size(barW, bottom - h * 0.20f), CornerRadius(barW * 0.25f))
        drawRoundRect(Color.White, Offset(w * 0.68f, h * 0.52f), Size(barW, bottom - h * 0.52f), CornerRadius(barW * 0.25f))
    }
}

@Composable
private fun SettingsInfoCircleIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val sw = size.minDimension * 0.075f
        drawCircle(Color.White, radius = size.minDimension * 0.42f, style = Stroke(width = sw))
        drawCircle(Color.White, radius = sw * 0.72f, center = Offset(center.x, size.height * 0.32f))
        drawLine(Color.White, Offset(center.x, size.height * 0.46f), Offset(center.x, size.height * 0.70f), strokeWidth = sw, cap = StrokeCap.Round)
    }
}

@Composable
private fun SettingsExternalLinkIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val sw = size.minDimension * 0.085f
        val box = Path().apply {
            moveTo(w * 0.52f, h * 0.22f)
            lineTo(w * 0.18f, h * 0.22f)
            lineTo(w * 0.18f, h * 0.82f)
            lineTo(w * 0.78f, h * 0.82f)
            lineTo(w * 0.78f, h * 0.48f)
        }
        drawPath(box, Color(0xFFB3B3B3), style = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round))
        drawLine(Color(0xFFB3B3B3), Offset(w * 0.48f, h * 0.52f), Offset(w * 0.84f, h * 0.16f), strokeWidth = sw, cap = StrokeCap.Round)
        val tip = Path().apply {
            moveTo(w * 0.62f, h * 0.16f)
            lineTo(w * 0.84f, h * 0.16f)
            lineTo(w * 0.84f, h * 0.38f)
        }
        drawPath(tip, Color(0xFFB3B3B3), style = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
}

@Composable
private fun Section(title: Int) {
    Text(stringResource(title).uppercase(), color = com.music.spotui.ui.theme.AppAccent, fontSize = 12.sp, fontWeight = FontWeight.Bold,
        letterSpacing = 1.sp, modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 8.dp))
}

@Composable
private fun Divider() = HorizontalDivider(color = Color(0xFF2A2A2A), modifier = Modifier.padding(top = 8.dp))

/** The app's accent colour, for everyone (the same palette the supporter sheet uses). */
@Composable
private fun AccentRow() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp)) {
        Text(stringResource(R.string.supporter_accent), color = Color.White, fontSize = 16.sp)
        Row(horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(14.dp), modifier = Modifier.padding(top = 10.dp)) {
            for (a in com.music.spotui.data.api.SupportReminder.Accent.entries) {
                val selected = com.music.spotui.data.api.SupportReminder.accent == a
                val name = stringResource(when (a) {
                    com.music.spotui.data.api.SupportReminder.Accent.GREEN -> R.string.color_green
                    com.music.spotui.data.api.SupportReminder.Accent.BLUE -> R.string.color_blue
                    com.music.spotui.data.api.SupportReminder.Accent.PURPLE -> R.string.color_purple
                    com.music.spotui.data.api.SupportReminder.Accent.PINK -> R.string.color_pink
                    com.music.spotui.data.api.SupportReminder.Accent.ORANGE -> R.string.color_orange
                })
                Box(
                    Modifier.size(40.dp)
                        .semantics { contentDescription = name; role = Role.RadioButton }
                        .clip(CircleShape).background(a.color)
                        .then(if (selected) Modifier.border(3.dp, Color.White, CircleShape) else Modifier)
                        .clickable { com.music.spotui.data.api.SupportReminder.setAccent(ctx, a) },
                )
            }
        }
    }
}

/**
 * "Crossfade": the length of the fade at the end of a song. The label says what it is: the two
 * songs never overlap (the page plays one media element), so this is a fade, not a true
 * crossfade. The default is 0: off, as before.
 */
@Composable
private fun CrossfadeRow() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val pref = com.music.spotui.data.preferences.CrossfadePref
    androidx.compose.foundation.layout.Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp)) {
        Text(stringResource(R.string.settings_crossfade_title), color = Color.White, fontSize = 16.sp)
        Text(
            stringResource(R.string.settings_crossfade_detail),
            color = Color(0xFFB3B3B3), fontSize = 12.sp,
            modifier = Modifier.padding(top = 2.dp),
        )
        Row(
            horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp),
            modifier = Modifier.padding(top = 10.dp),
        ) {
            for (v in listOf(0, 3, 6, 9, 12)) {
                val selected = pref.seconds == v
                Text(
                    if (v == 0) stringResource(R.string.settings_crossfade_off)
                    else stringResource(R.string.settings_crossfade_seconds, v),
                    color = if (selected) Color.Black else Color.White, fontSize = 14.sp,
                    modifier = Modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(50))
                        .background(if (selected) com.music.spotui.ui.theme.AppAccent else Color(0xFF2A2A2A))
                        .clickable { pref.set(ctx, v) }
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                )
            }
        }
    }
}

/** Screen rotation: portrait (default), automatic or landscape. */
@Composable
private fun OrientationRow() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val pref = com.music.spotui.data.preferences.OrientationPref
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp)) {
        Text(stringResource(R.string.settings_rotation_title), color = Color.White, fontSize = 16.sp)
        Row(horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 10.dp)) {
            for ((value, label) in listOf(
                pref.PORTRAIT to R.string.settings_rotation_portrait,
                pref.AUTO to R.string.settings_rotation_auto,
                pref.LANDSCAPE to R.string.settings_rotation_landscape,
            )) {
                val selected = pref.mode == value
                Text(
                    stringResource(label),
                    color = if (selected) Color.Black else Color.White, fontSize = 14.sp,
                    modifier = Modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(50))
                        .background(if (selected) com.music.spotui.ui.theme.AppAccent else Color(0xFF2A2A2A))
                        .clickable { pref.set(ctx, value) }
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                )
            }
        }
    }
}

/** "App language": Automatic (French or English) or any language with Spotify's labels. */
@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
private fun LanguageRow() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val current = remember { com.music.spotui.data.AppLanguage.current(ctx) }
    var picking by remember { androidx.compose.runtime.mutableStateOf(false) }
    val auto = stringResource(R.string.language_auto)
    fun label(tag: String) = if (tag == com.music.spotui.data.AppLanguage.SYSTEM) auto else com.music.spotui.data.AppLanguage.nativeName(tag)
    androidx.compose.foundation.layout.Column(
        Modifier.fillMaxWidth().clickable { picking = true }.padding(horizontal = 20.dp, vertical = 10.dp),
    ) {
        Text(stringResource(R.string.settings_item_app_language_title), color = Color.White, fontSize = 16.sp)
        Text(label(current), color = Color(0xFFB3B3B3), fontSize = 12.sp)
    }
    if (picking) androidx.compose.material3.ModalBottomSheet(
        onDismissRequest = { picking = false },
        containerColor = Color(0xFF282828),
    ) {
        androidx.compose.foundation.lazy.LazyColumn(Modifier.fillMaxWidth().padding(bottom = 16.dp)) {
            item {
                Text(stringResource(R.string.settings_item_app_language_title), color = Color.White, fontSize = 18.sp,
                    fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
                Text(stringResource(R.string.language_partial_note), color = Color(0xFFB3B3B3), fontSize = 12.sp,
                    modifier = Modifier.padding(start = 20.dp, end = 20.dp, bottom = 8.dp))
            }
            items(com.music.spotui.data.AppLanguage.AVAILABLE.size) { i ->
                val tag = com.music.spotui.data.AppLanguage.AVAILABLE[i]
                val selected = tag == current
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp).clickable {
                        picking = false
                        if (!selected) {
                            com.music.spotui.data.AppLanguage.apply(ctx, tag)
                            // Screens take the new language when the activity is rebuilt.
                            generateSequence(ctx) { (it as? android.content.ContextWrapper)?.baseContext }
                                .filterIsInstance<android.app.Activity>().firstOrNull()?.recreate()
                        }
                    }.padding(horizontal = 20.dp, vertical = 8.dp),
                ) {
                    androidx.compose.foundation.layout.Column(Modifier.weight(1f)) {
                        Text(label(tag), color = if (selected) com.music.spotui.ui.theme.AppAccent else Color.White, fontSize = 16.sp)
                        if (tag == com.music.spotui.data.AppLanguage.SYSTEM)
                            Text(stringResource(R.string.language_auto_detail), color = Color(0xFFB3B3B3), fontSize = 12.sp)
                    }
                    if (selected) androidx.compose.material3.Icon(androidx.compose.material.icons.Icons.Default.Check, null, tint = com.music.spotui.ui.theme.AppAccent)
                }
            }
        }
    }
}

/** "Remove all downloads", with the space they take; asks first, like the official app. */
@Composable
private fun RemoveDownloadsRow() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    var ask by remember { androidx.compose.runtime.mutableStateOf(false) }
    val size = android.text.format.Formatter.formatShortFileSize(ctx, com.music.spotui.data.offline.OfflineStore.totalBytes())
    androidx.compose.foundation.layout.Column(
        Modifier.fillMaxWidth().clickable { ask = true }.padding(horizontal = 20.dp, vertical = 10.dp),
    ) {
        Text(stringResource(R.string.settings_item_remove_downloads_title), color = Color.White, fontSize = 16.sp)
        Text(stringResource(R.string.downloads_size, size), color = Color(0xFFB3B3B3), fontSize = 12.sp)
    }
    if (ask) androidx.compose.material3.AlertDialog(
        onDismissRequest = { ask = false },
        containerColor = Color(0xFF282828),
        title = { Text(stringResource(R.string.settings_storage_remove_downloads_dialog_title), color = Color.White) },
        text = { Text(stringResource(R.string.playlist_entity_remove_download_dialog_description), color = Color(0xFFB3B3B3)) },
        confirmButton = {
            androidx.compose.material3.TextButton(onClick = {
                ask = false
                com.music.spotui.data.offline.OfflineDownloader.removeAll()
            }) { Text(stringResource(R.string.playlist_entity_remove_download_dialog_positive_button), color = com.music.spotui.ui.theme.AppAccent) }
        },
        dismissButton = {
            androidx.compose.material3.TextButton(onClick = { ask = false }) {
                Text(stringResource(R.string.add_to_playlist_button_cancel), color = Color.White)
            }
        },
    )
}



@Composable
private fun OptionRow(label: String, detail: String, checked: Boolean,
    enabled: Boolean = true, onChecked: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier.fillMaxWidth().heightIn(min = 64.dp)
            .toggleable(checked, enabled = enabled, role = Role.Switch, onValueChange = onChecked)
            .padding(horizontal = 20.dp, vertical = 10.dp)) {
        androidx.compose.foundation.layout.Column(Modifier.weight(1f)) {
            Text(label, color = Color.White, fontSize = 16.sp)
            Text(detail, color = Color(0xFFB3B3B3), fontSize = 12.sp)
        }
        androidx.compose.material3.Switch(checked = checked, enabled = enabled, onCheckedChange = null)
    }
}

/** "Check for updates now": the launch check can be off; this one always asks. */
@Composable
private fun CheckUpdateRow() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var checking by remember { androidx.compose.runtime.mutableStateOf(false) }
    androidx.compose.foundation.layout.Column(
        Modifier.fillMaxWidth().clickable(enabled = !checking) {
            if (checking) return@clickable
            checking = true
            scope.launch {
                val found = runCatching { com.music.spotui.data.api.UpdateChecker.check(ctx, force = true) }.getOrNull()
                checking = false
                // The card is the app's one update UI: fill it, it shows itself.
                if (found != null) com.music.spotui.updateRelease.value = found
                else android.widget.Toast.makeText(ctx, ctx.getString(R.string.settings_update_check_latest), android.widget.Toast.LENGTH_SHORT).show()
            }
        }.padding(horizontal = 20.dp, vertical = 10.dp),
    ) {
        Text(
            stringResource(if (checking) R.string.settings_update_checking else R.string.settings_check_update_title),
            color = Color.White, fontSize = 16.sp,
        )
        Text(stringResource(R.string.settings_check_update_detail), color = Color(0xFFB3B3B3), fontSize = 12.sp)
    }
}

/**
 * Hands the exported report to the share sheet. The file goes through the app's FileProvider;
 * if the provider refuses the path (external storage absent), the report's own path is shared
 * instead, so the tester still has something to send.
 */
private fun shareDiagnosticReport(context: android.content.Context, file: java.io.File) {
    val send = android.content.Intent(android.content.Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(android.content.Intent.EXTRA_SUBJECT, "Myspoti diagnostic report")
    }
    val uri = runCatching {
        androidx.core.content.FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
    }.getOrNull()
    if (uri != null) {
        send.type = "application/octet-stream"
        send.putExtra(android.content.Intent.EXTRA_STREAM, uri)
        send.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION)
    } else {
        send.putExtra(android.content.Intent.EXTRA_TEXT, "Myspoti diagnostic report: ${file.absolutePath}")
    }
    context.startActivity(android.content.Intent.createChooser(send, null).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
}

@Composable
private fun PlaybackCachingSection() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    Section(R.string.settings_section_caching)
    OptionRow(
        label = stringResource(R.string.settings_preloading_title),
        detail = stringResource(R.string.settings_preloading_detail),
        checked = com.music.spotui.data.preferences.CacheSettingsPref.preloadingEnabled,
        onChecked = { com.music.spotui.data.preferences.CacheSettingsPref.setEnabled(ctx, it) },
    )
    if (com.music.spotui.data.preferences.CacheSettingsPref.preloadingEnabled) {
        PreloadDepthRow()
        CacheCapRow()
        ClearCacheRow()
    }
    Divider()
}

@Composable
private fun PreloadDepthRow() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val pref = com.music.spotui.data.preferences.CacheSettingsPref
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp)) {
        Text(stringResource(R.string.settings_preload_depth_title), color = Color.White, fontSize = 16.sp)
        Text(
            stringResource(R.string.settings_preload_depth_detail),
            color = Color(0xFFB3B3B3), fontSize = 12.sp,
            modifier = Modifier.padding(top = 2.dp),
        )
        Row(
            horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 10.dp)
                .horizontalScroll(rememberScrollState()),
        ) {
            for (count in listOf(1, 2, 3, 5, 8, 10)) {
                val selected = pref.preloadCount == count
                Text(
                    "$count ${if (count == 1) "track" else "tracks"}",
                    color = if (selected) Color.Black else Color.White, fontSize = 14.sp,
                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                    modifier = Modifier
                        .clip(RoundedCornerShape(16.dp))
                        .background(if (selected) com.music.spotui.ui.theme.AppAccent else Color(0xFF282828))
                        .clickable { pref.setCount(ctx, count) }
                        .padding(horizontal = 14.dp, vertical = 6.dp),
                )
            }
        }
    }
}

@Composable
private fun CacheCapRow() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val pref = com.music.spotui.data.preferences.CacheSettingsPref
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp)) {
        Text(stringResource(R.string.settings_cache_cap_title), color = Color.White, fontSize = 16.sp)
        Text(
            stringResource(R.string.settings_cache_cap_detail),
            color = Color(0xFFB3B3B3), fontSize = 12.sp,
            modifier = Modifier.padding(top = 2.dp),
        )
        Row(
            horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 10.dp)
                .horizontalScroll(rememberScrollState()),
        ) {
            val options = listOf(
                500 to "500 MB",
                1000 to "1 GB",
                2000 to "2 GB",
                5000 to "5 GB",
                0 to "Unlimited",
            )
            for ((mb, label) in options) {
                val selected = pref.cacheCapMb == mb
                Text(
                    label,
                    color = if (selected) Color.Black else Color.White, fontSize = 14.sp,
                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                    modifier = Modifier
                        .clip(RoundedCornerShape(16.dp))
                        .background(if (selected) com.music.spotui.ui.theme.AppAccent else Color(0xFF282828))
                        .clickable { pref.setCapMb(ctx, mb) }
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                )
            }
        }
    }
}

@Composable
private fun ClearCacheRow() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    var sizeText by remember(com.music.spotui.data.cache.PlaybackCacheStore.cachedTracks.size) {
        mutableStateOf(android.text.format.Formatter.formatShortFileSize(ctx, com.music.spotui.data.cache.PlaybackCacheStore.totalBytes()))
    }
    Column(
        Modifier.fillMaxWidth()
            .clickable {
                com.music.spotui.data.cache.PlaybackCacheStore.clearAll()
                sizeText = android.text.format.Formatter.formatShortFileSize(ctx, com.music.spotui.data.cache.PlaybackCacheStore.totalBytes())
                android.widget.Toast.makeText(ctx, "Playback cache cleared", android.widget.Toast.LENGTH_SHORT).show()
            }
            .padding(horizontal = 20.dp, vertical = 10.dp),
    ) {
        Text(stringResource(R.string.settings_clear_cache_title), color = Color.White, fontSize = 16.sp)
        Text(
            stringResource(R.string.settings_clear_cache_detail, sizeText),
            color = Color(0xFFB3B3B3), fontSize = 12.sp,
            modifier = Modifier.padding(top = 2.dp),
        )
    }
}


@Composable
private fun DeveloperModeSection() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val devEnabled = com.music.spotui.data.preferences.DeveloperModePref.on
    var filterErrorsOnly by remember { mutableStateOf(false) }
    var showEngineLogTail by remember { mutableStateOf(true) }
    var refreshTick by remember { androidx.compose.runtime.mutableIntStateOf(0) }

    Text(
        "DEVELOPER",
        color = com.music.spotui.ui.theme.AppAccent,
        fontSize = 12.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = 1.sp,
        modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 8.dp),
    )
    OptionRow(
        label = "Developer Mode",
        detail = "Inspect live player state, runtime errors, bridge diagnostics, and debug tools",
        checked = devEnabled,
        onChecked = { com.music.spotui.data.preferences.DeveloperModePref.set(ctx, it) },
    )
    if (!devEnabled) return

    androidx.compose.runtime.LaunchedEffect(devEnabled) {
        while (devEnabled) {
            kotlinx.coroutines.delay(2_000L)
            refreshTick++
        }
    }

    val runtimeStarted = app.myspoti.host.android.MyspotiRuntime.isStarted
    val bridgeReady = if (runtimeStarted) runCatching { app.myspoti.host.android.MyspotiRuntime.api.ready.value }.getOrDefault(false) else false
    val drmMissing = if (runtimeStarted) runCatching { app.myspoti.host.android.MyspotiRuntime.spotify.player.drmMissing.value }.getOrDefault(false) else false
    val localActive = com.music.spotui.di.LocalPlayer.active.value
    val np = com.music.spotui.di.SongPlayer.nowPlaying.value
    val activeDev = com.music.spotui.di.SongPlayer.activeDevice.value
    val online = com.music.spotui.data.offline.OfflineStore.isOnline(ctx)
    val downloadedCount = com.music.spotui.data.offline.OfflineStore.tracks.size
    val cachedCount = com.music.spotui.data.cache.PlaybackCacheStore.cachedTracks.size
    val recapCount = remember(refreshTick) { runCatching { com.music.spotui.data.local.ListenHistory.all().size }.getOrDefault(0) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 8.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(Color(0xFF1E1E1E))
            .padding(14.dp),
        verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(10.dp),
    ) {
        Text(
            text = "Runtime & Player Diagnostics",
            color = Color.White,
            fontSize = 15.sp,
            fontWeight = FontWeight.Bold,
        )

        val statusLines = remember(refreshTick, bridgeReady, drmMissing, localActive, np, activeDev, online, downloadedCount, cachedCount, recapCount) {
            listOf(
                "Engine Ready" to (if (bridgeReady) "READY (WebView Bridge Active)" else "WAITING / NOT READY"),
                "Active Engine" to (if (localActive) "LocalPlayer (${if (com.music.spotui.di.LocalPlayer.fallbackMode) "BitChord/Cache" else "Local/Downloads"})" else "Spotify Web Player"),
                "Playback State" to "playing=${com.music.spotui.di.SongPlayer.isPlaying()} buffering=${com.music.spotui.di.SongPlayer.isBuffering} episode=${com.music.spotui.di.SongPlayer.isEpisode}",
                "Current URI / ID" to "${np.uri.ifBlank { "(none)" }} | id=${com.music.spotui.di.SongPlayer.currentTrackId.ifBlank { "(none)" }}",
                "Context URI" to np.contextUri.ifBlank { "(none)" },
                "Connect Device" to (activeDev?.let { "${it.name} (${it.id.take(8)})" } ?: "This Phone"),
                "Widevine DRM" to (if (drmMissing) "MISSING (BitChord Fallback Active)" else "OK"),
                "Network / Saver" to "online=$online | dataSaver=${com.music.spotui.data.DataSaver.active}",
                "Storage & Recap" to "Downloads=$downloadedCount | Cached=$cachedCount | Recap Listens=$recapCount",
            )
        }

        statusLines.forEach { (k, v) ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = androidx.compose.foundation.layout.Arrangement.SpaceBetween,
            ) {
                Text(k, color = Color(0xFFB3B3B3), fontSize = 12.sp, modifier = Modifier.weight(0.38f))
                Text(v, color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(0.62f))
            }
        }

        // Quick Debug Actions
        Row(
            horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp),
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(top = 4.dp),
        ) {
            DevActionPill("Restart Player") {
                scope.launch {
                    com.music.spotui.di.SongPlayer.restartPlayerEngine()
                    android.widget.Toast.makeText(ctx, "Player engine restarted", android.widget.Toast.LENGTH_SHORT).show()
                }
            }
            DevActionPill("Test Recovery Modal") {
                com.music.spotui.ui.components.PlayerRecoveryModal.promptPlaybackStuck("Debug Test Track")
            }
            DevActionPill("Copy Logs") {
                val cm = ctx.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as? android.content.ClipboardManager
                val text = com.music.spotui.data.local.DeveloperLogStore.formatAll(includeEngineLog = true)
                cm?.setPrimaryClip(android.content.ClipData.newPlainText("Spotifusion Debug Logs", text))
                android.widget.Toast.makeText(ctx, "Debug logs copied to clipboard", android.widget.Toast.LENGTH_SHORT).show()
            }
            DevActionPill("Clear Logs") {
                com.music.spotui.data.local.DeveloperLogStore.clear()
                android.widget.Toast.makeText(ctx, "Developer logs cleared", android.widget.Toast.LENGTH_SHORT).show()
            }
            DevActionPill("Clear Feed Cache") {
                com.music.spotui.data.api.Api.HomeCache.clear()
                com.music.spotui.data.api.EditablePlaylists.cachedList = null
                android.widget.Toast.makeText(ctx, "Feed & screen caches cleared", android.widget.Toast.LENGTH_SHORT).show()
            }
        }

        // Filter toggles for the live error & event console
        Row(
            horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
        ) {
            DevFilterChip("All Events", selected = !filterErrorsOnly) { filterErrorsOnly = false }
            DevFilterChip("Errors & Warnings", selected = filterErrorsOnly) { filterErrorsOnly = true }
            DevFilterChip(if (showEngineLogTail) "Hide Engine Log" else "Show Engine Log", selected = showEngineLogTail) {
                showEngineLogTail = !showEngineLogTail
            }
        }

        val devEntries = com.music.spotui.data.local.DeveloperLogStore.entries.filter {
            !filterErrorsOnly || it.level != com.music.spotui.data.local.DeveloperLogStore.Level.INFO
        }
        val engineLines = remember(refreshTick, filterErrorsOnly, showEngineLogTail) {
            if (!showEngineLogTail) emptyList()
            else runCatching { app.myspoti.host.android.Logbook.recent().lines() }.getOrDefault(emptyList())
                .filter { line ->
                    line.isNotBlank() && (!filterErrorsOnly || line.contains("error", ignoreCase = true) || line.contains("fail", ignoreCase = true) || line.contains("refus", ignoreCase = true) || line.contains("402") || line.contains("warn", ignoreCase = true) || line.contains("timeout", ignoreCase = true))
                }
                .takeLast(45)
                .asReversed()
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(8.dp))
                .background(Color(0xFF121212))
                .padding(10.dp),
            verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(6.dp),
        ) {
            Text(
                text = "Live Console (${devEntries.size} dev events, ${engineLines.size} engine lines)",
                color = com.music.spotui.ui.theme.AppAccent,
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
            )
            if (devEntries.isEmpty() && engineLines.isEmpty()) {
                Text(
                    text = "No matching errors or events recorded yet.",
                    color = Color.Gray,
                    fontSize = 12.sp,
                )
            } else {
                devEntries.take(25).forEach { entry ->
                    val badgeColor = when (entry.level) {
                        com.music.spotui.data.local.DeveloperLogStore.Level.ERROR -> Color(0xFFFF6B6B)
                        com.music.spotui.data.local.DeveloperLogStore.Level.WARN -> Color(0xFFFFD166)
                        com.music.spotui.data.local.DeveloperLogStore.Level.INFO -> Color(0xFF8ECAE6)
                    }
                    Column(modifier = Modifier.fillMaxWidth()) {
                        Text(
                            text = "${entry.timestamp} [${entry.level}/${entry.tag}] ${entry.message}",
                            color = badgeColor,
                            fontSize = 11.5.sp,
                            lineHeight = 15.sp,
                        )
                        if (!entry.details.isNullOrBlank()) {
                            Text(
                                text = entry.details,
                                color = Color(0xFFB3B3B3),
                                fontSize = 10.5.sp,
                                lineHeight = 14.sp,
                                maxLines = 4,
                            )
                        }
                    }
                }
                engineLines.forEach { line ->
                    val isErr = line.contains("error", ignoreCase = true) || line.contains("fail", ignoreCase = true) || line.contains("402") || line.contains("refus", ignoreCase = true)
                    Text(
                        text = line,
                        color = if (isErr) Color(0xFFFF8A8A) else Color(0xFFD0D0D0),
                        fontSize = 11.sp,
                        lineHeight = 14.sp,
                    )
                }
            }
        }
    }
}

@Composable
private fun DevActionPill(label: String, onClick: () -> Unit) {
    Text(
        text = label,
        color = Color.Black,
        fontSize = 12.sp,
        fontWeight = FontWeight.Bold,
        modifier = Modifier
            .clip(RoundedCornerShape(50))
            .background(com.music.spotui.ui.theme.AppAccent)
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 6.dp),
    )
}

@Composable
private fun AutoRestartPlayerSection() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val pref = com.music.spotui.data.preferences.AutoRestartPlayerPref
    OptionRow(
        label = "Automatic player engine restart",
        detail = "Automatically restart the player engine when playback gets stuck before prompting",
        checked = pref.on,
        onChecked = { pref.setOn(ctx, it) },
    )
    if (pref.on) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 8.dp)) {
            Text("Max auto-restart attempts", color = Color.White, fontSize = 15.sp)
            Text(
                "Number of automatic recovery attempts before showing the restart prompt",
                color = Color(0xFFB3B3B3),
                fontSize = 12.sp,
                modifier = Modifier.padding(top = 2.dp),
            )
            Row(
                horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(top = 10.dp),
            ) {
                for (count in listOf(1, 2, 3, 5)) {
                    val selected = pref.maxAttempts == count
                    Text(
                        "$count ${if (count == 1) "attempt" else "attempts"}",
                        color = if (selected) Color.Black else Color.White,
                        fontSize = 13.5.sp,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(if (selected) com.music.spotui.ui.theme.AppAccent else Color(0xFF2A2A2A))
                            .clickable { pref.setAttempts(ctx, count) }
                            .padding(horizontal = 14.dp, vertical = 7.dp),
                    )
                }
            }
        }
    }
    Divider()
}

@Composable
private fun DevFilterChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Text(
        text = label,
        color = if (selected) Color.Black else Color.White,
        fontSize = 11.5.sp,
        fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
        modifier = Modifier
            .clip(RoundedCornerShape(50))
            .background(if (selected) Color.White else Color(0xFF2C2C2C))
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 5.dp),
    )
}

/**
 * Spicy Lyrics (opt-in, OFF by default): master switch gates both the API source and renderer.
 * The user's own API key lives in private preferences only — never in the repo or APK.
 */
@Composable
private fun SpicyLyricsSection() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val enabled = com.music.spotui.data.preferences.SpicyLyricsPref.enabled
    var keyDraft by remember(com.music.spotui.data.preferences.SpicyKeyPref.key) {
        androidx.compose.runtime.mutableStateOf(com.music.spotui.data.preferences.SpicyKeyPref.key)
    }
    var keyStatus by remember { androidx.compose.runtime.mutableStateOf<Int?>(null) }
    var testing by remember { androidx.compose.runtime.mutableStateOf(false) }

    Section(R.string.spicy_lyrics_title)
    OptionRow(
        label = stringResource(R.string.spicy_lyrics_title),
        detail = stringResource(R.string.spicy_lyrics_detail),
        checked = enabled,
        onChecked = { com.music.spotui.data.preferences.SpicyLyricsPref.setEnabled(ctx, it) },
    )
    if (!enabled) {
        Divider()
        return
    }

    // API key: masked field + Test.
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 8.dp)) {
        Text(stringResource(R.string.spicy_key_label), color = Color.White, fontSize = 16.sp)
        Text(
            stringResource(R.string.spicy_key_detail),
            color = Color(0xFFB3B3B3), fontSize = 12.sp,
            modifier = Modifier.padding(top = 2.dp, bottom = 8.dp),
        )
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            androidx.compose.foundation.text.BasicTextField(
                value = keyDraft,
                onValueChange = {
                    keyDraft = it
                    keyStatus = null
                    com.music.spotui.data.preferences.SpicyKeyPref.set(ctx, it)
                },
                singleLine = true,
                textStyle = androidx.compose.ui.text.TextStyle(color = Color.White, fontSize = 14.sp),
                cursorBrush = androidx.compose.ui.graphics.SolidColor(com.music.spotui.ui.theme.AppAccent),
                visualTransformation = androidx.compose.ui.text.input.PasswordVisualTransformation(),
                keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
                    keyboardType = androidx.compose.ui.text.input.KeyboardType.Password,
                ),
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(8.dp))
                    .background(Color(0xFF1A1A1A))
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                decorationBox = { inner ->
                    androidx.compose.foundation.layout.Box {
                        if (keyDraft.isEmpty()) {
                            Text("sl_sk_…", color = Color(0xFF6A6A6A), fontSize = 14.sp)
                        }
                        inner()
                    }
                },
            )
            Text(
                stringResource(R.string.spicy_key_test),
                color = Color.Black, fontSize = 14.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(if (testing) Color(0xFF9E9E9E) else com.music.spotui.ui.theme.AppAccent)
                    .clickable(enabled = !testing) {
                        if (testing) return@clickable
                        testing = true
                        keyStatus = null
                        scope.launch(kotlinx.coroutines.Dispatchers.IO) {
                            val reason = com.music.spotui.data.api.SpicyLyricsApi.testKey(keyDraft)
                            keyStatus = when (reason) {
                                null -> R.string.spicy_key_ok
                                com.music.spotui.data.api.SpicyLyricsApi.Reason.NO_KEY -> R.string.spicy_key_status_no_key
                                com.music.spotui.data.api.SpicyLyricsApi.Reason.KEY_INVALID -> R.string.spicy_key_status_invalid
                                com.music.spotui.data.api.SpicyLyricsApi.Reason.RATE_LIMITED -> R.string.spicy_key_status_rate
                                else -> R.string.spicy_key_status_network
                            }
                            testing = false
                        }
                    }
                    .padding(horizontal = 16.dp, vertical = 10.dp),
            )
        }
        keyStatus?.let {
            Text(
                stringResource(it),
                color = if (it == R.string.spicy_key_ok) Color(0xFF4CAF50) else Color(0xFFFF8A65),
                fontSize = 12.sp,
                modifier = Modifier.padding(top = 6.dp),
            )
        }
        Text(
            stringResource(R.string.spicy_get_key),
            color = com.music.spotui.ui.theme.AppAccent, fontSize = 13.sp,
            modifier = Modifier
                .padding(top = 8.dp)
                .clip(RoundedCornerShape(8.dp))
                .clickable {
                    runCatching {
                        ctx.startActivity(
                            android.content.Intent(
                                android.content.Intent.ACTION_VIEW,
                                android.net.Uri.parse("https://developers.spicylyrics.org"),
                            ),
                        )
                    }
                }
                .padding(horizontal = 4.dp, vertical = 2.dp),
        )
    }

    OptionRow(
        label = stringResource(R.string.spicy_word_timing),
        detail = stringResource(R.string.spicy_word_timing_detail),
        checked = com.music.spotui.data.preferences.SpicyLyricsPref.wordTiming,
        onChecked = { com.music.spotui.data.preferences.SpicyLyricsPref.setWordTiming(ctx, it) },
    )
    SpicyRomanizationRow()
    OptionRow(
        label = stringResource(R.string.spicy_translation),
        detail = stringResource(R.string.spicy_translation_detail),
        checked = com.music.spotui.data.preferences.SpicyLyricsPref.translation,
        onChecked = { com.music.spotui.data.preferences.SpicyLyricsPref.setTranslation(ctx, it) },
    )
    OptionRow(
        label = stringResource(R.string.spicy_background),
        detail = stringResource(R.string.spicy_background_detail),
        checked = com.music.spotui.data.preferences.SpicyLyricsPref.dynamicBackground,
        onChecked = { com.music.spotui.data.preferences.SpicyLyricsPref.setDynamicBackground(ctx, it) },
    )
    if (com.music.spotui.data.preferences.SpicyLyricsPref.dynamicBackground) {
        SpicyValueRow(
            title = stringResource(R.string.spicy_background_blur),
            options = listOf(0, 8, 16, 24, 32, 48),
            selected = com.music.spotui.data.preferences.SpicyLyricsPref.blurPx,
            label = { "$it dp" },
            onSelect = { com.music.spotui.data.preferences.SpicyLyricsPref.setBlurPx(ctx, it) },
        )
    }
    SpicyValueRow(
        title = stringResource(R.string.spicy_lyrics_size),
        options = listOf(60, 80, 100, 120, 150, 200),
        selected = com.music.spotui.data.preferences.SpicyLyricsPref.lyricsSizePercent,
        label = { "$it%" },
        onSelect = { com.music.spotui.data.preferences.SpicyLyricsPref.setLyricsSizePercent(ctx, it) },
    )
    SpicyValueRow(
        title = stringResource(R.string.spicy_offset),
        options = listOf(-5000, -2000, -1000, -500, -250, 0, 250, 500, 1000, 2000, 5000),
        selected = com.music.spotui.data.preferences.SpicyLyricsPref.playbackOffsetMs,
        label = { if (it == 0) "0 ms" else "${if (it > 0) "+" else ""}$it ms" },
        onSelect = { com.music.spotui.data.preferences.SpicyLyricsPref.setPlaybackOffsetMs(ctx, it) },
    )
    Divider()
}

@Composable
private fun SpicyRomanizationRow() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val pref = com.music.spotui.data.preferences.SpicyLyricsPref
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp)) {
        Text(stringResource(R.string.spicy_romanization), color = Color.White, fontSize = 16.sp)
        Row(
            horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 10.dp)
                .horizontalScroll(rememberScrollState()),
        ) {
            val modes = listOf(
                com.music.spotui.data.preferences.SpicyLyricsPref.Romanization.OFF to stringResource(R.string.spicy_romanization_off),
                com.music.spotui.data.preferences.SpicyLyricsPref.Romanization.UNDER_LINE to stringResource(R.string.spicy_romanization_under),
                com.music.spotui.data.preferences.SpicyLyricsPref.Romanization.REPLACE to stringResource(R.string.spicy_romanization_replace),
            )
            for ((mode, label) in modes) {
                DevFilterChip(label = label, selected = pref.romanization == mode) {
                    pref.setRomanization(ctx, mode)
                }
            }
        }
    }
}

@Composable
private fun SpicyValueRow(
    title: String,
    options: List<Int>,
    selected: Int,
    label: (Int) -> String,
    onSelect: (Int) -> Unit,
) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp)) {
        Text(title, color = Color.White, fontSize = 16.sp)
        Row(
            horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 10.dp)
                .horizontalScroll(rememberScrollState()),
        ) {
            for (value in options) {
                DevFilterChip(label = label(value), selected = selected == value) { onSelect(value) }
            }
        }
    }
}


/** Centered Spotify-style white pill button at the bottom of Settings to sign out. */
@Composable
private fun LogoutButton() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    var ask by remember { mutableStateOf(false) }
    Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .clip(RoundedCornerShape(50))
                .background(Color.White)
                .clickable { ask = true }
                .padding(horizontal = 32.dp, vertical = 12.dp),
        ) {
            Text(
                text = "Log out",
                color = Color.Black,
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold,
            )
        }
    }
    if (ask) LogoutConfirmDialog(
        onDismiss = { ask = false },
        onConfirm = {
            ask = false
            com.music.spotui.di.SessionActions.logout(ctx)
        },
    )
}

@Composable
private fun LogoutConfirmDialog(onDismiss: () -> Unit, onConfirm: () -> Unit) {
    androidx.compose.material3.AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Color(0xFF282828),
        title = { Text("Log out", color = Color.White) },
        text = { Text("You will be signed out of your Spotify account on this device.", color = Color(0xFFB3B3B3)) },
        confirmButton = {
            androidx.compose.material3.TextButton(onClick = onConfirm) {
                Text("Log out", color = AppAccent)
            }
        },
        dismissButton = {
            androidx.compose.material3.TextButton(onClick = onDismiss) {
                Text("Cancel", color = Color.White)
            }
        },
    )
}

@Composable
private fun AudioEffectsSection() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val pref = com.music.spotui.data.preferences.AudioEffectsPref

    Text(
        "EQUALIZER & AUDIO",
        color = AppAccent,
        fontSize = 12.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = 1.sp,
        modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 8.dp),
    )
    OptionRow(
        label = "Equalizer",
        detail = "5-band EQ and Bass Boost (applies to local, download, and supported audio sessions)",
        checked = pref.eqEnabled,
        onChecked = pref::setEqEnabled,
    )
    if (pref.eqEnabled) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 6.dp),
        ) {
            pref.PRESETS.keys.forEach { name ->
                DevFilterChip(label = name, selected = pref.eqPreset == name) {
                    pref.setPreset(name)
                }
            }
        }
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 4.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            pref.BAND_LABELS.forEachIndexed { idx, label ->
                val valueMb = pref.eqBandsMb.getOrElse(idx) { 0 }
                val dbText = String.format(java.util.Locale.US, "%+.1f dB", valueMb / 100f)
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                    Text(label, color = Color(0xFFB3B3B3), fontSize = 12.sp, modifier = Modifier.width(56.dp))
                    androidx.compose.material3.Slider(
                        value = valueMb.toFloat(),
                        onValueChange = { pref.setBandMb(idx, it.toInt()) },
                        valueRange = -1500f..1500f,
                        modifier = Modifier.weight(1f),
                        colors = androidx.compose.material3.SliderDefaults.colors(
                            thumbColor = AppAccent,
                            activeTrackColor = AppAccent,
                            inactiveTrackColor = Color(0xFF3A3A3A),
                        ),
                    )
                    Text(dbText, color = Color.White, fontSize = 11.5.sp, modifier = Modifier.width(52.dp), textAlign = TextAlign.End)
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                Text("Bass", color = Color(0xFFB3B3B3), fontSize = 12.sp, modifier = Modifier.width(56.dp))
                androidx.compose.material3.Slider(
                    value = pref.bassBoostStrength.toFloat(),
                    onValueChange = { pref.setBassBoost(it.toInt()) },
                    valueRange = 0f..1000f,
                    modifier = Modifier.weight(1f),
                    colors = androidx.compose.material3.SliderDefaults.colors(
                        thumbColor = AppAccent,
                        activeTrackColor = AppAccent,
                        inactiveTrackColor = Color(0xFF3A3A3A),
                    ),
                )
                Text("${pref.bassBoostStrength / 10}%", color = Color.White, fontSize = 11.5.sp, modifier = Modifier.width(52.dp), textAlign = TextAlign.End)
            }
        }
    }
    Column(
        Modifier.fillMaxWidth()
            .clickable { com.music.spotui.di.AudioEffectsEngine.openSystemEqualizer(ctx) }
            .padding(horizontal = 20.dp, vertical = 10.dp),
    ) {
        Text("Open system equalizer", color = Color.White, fontSize = 16.sp)
        Text("Launch your device's built-in audio effects panel", color = Color(0xFFB3B3B3), fontSize = 12.sp)
    }
    OptionRow(
        label = "Volume normalization",
        detail = "Apply gentle loudness lift for quieter tracks on supported audio sessions",
        checked = pref.volumeNormalization,
        onChecked = pref::setVolumeNormalization,
    )
    OptionRow(
        label = "Mono audio",
        detail = "Combine left and right channels into one channel (local & downloaded playback)",
        checked = pref.monoAudio,
        onChecked = pref::setMonoAudio,
    )
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 6.dp)) {
        val balText = when {
            pref.audioBalance < -0.05f -> "Left ${(-pref.audioBalance * 100).toInt()}%"
            pref.audioBalance > 0.05f -> "Right ${(pref.audioBalance * 100).toInt()}%"
            else -> "Center"
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Audio balance", color = Color.White, fontSize = 16.sp)
            Text(balText, color = Color(0xFFB3B3B3), fontSize = 12.sp)
        }
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Text("L", color = Color(0xFFB3B3B3), fontSize = 12.sp)
            androidx.compose.material3.Slider(
                value = pref.audioBalance,
                onValueChange = pref::setAudioBalance,
                valueRange = -1f..1f,
                modifier = Modifier.weight(1f).padding(horizontal = 8.dp),
                colors = androidx.compose.material3.SliderDefaults.colors(
                    thumbColor = AppAccent,
                    activeTrackColor = AppAccent,
                    inactiveTrackColor = Color(0xFF3A3A3A),
                ),
            )
            Text("R", color = Color(0xFFB3B3B3), fontSize = 12.sp)
        }
    }
    OptionRow(
        label = "Skip silence",
        detail = "Automatically skip silent pauses in podcasts and local playback",
        checked = pref.skipSilence,
        onChecked = pref::setSkipSilence,
    )
}

@Composable
private fun SettingsBackupSection() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val exportLauncher = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.CreateDocument("application/json"),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val res = runCatching {
                val json = com.music.spotui.data.preferences.SettingsBackup.exportJson(ctx)
                kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                    ctx.contentResolver.openOutputStream(uri)?.use { it.write(json.toByteArray(Charsets.UTF_8)) }
                        ?: error("Cannot open destination")
                }
            }
            val msg = if (res.isSuccess) "Settings backup saved" else "Backup failed: ${res.exceptionOrNull()?.message}"
            android.widget.Toast.makeText(ctx, msg, android.widget.Toast.LENGTH_SHORT).show()
        }
    }
    val importLauncher = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.OpenDocument(),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val res = runCatching {
                val json = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                    ctx.contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.readText()
                        ?: error("Cannot read file")
                }
                com.music.spotui.data.preferences.SettingsBackup.importJson(ctx, json)
            }
            val msg = if (res.isSuccess) "Restored ${res.getOrThrow()} settings — restart app to apply all"
            else "Restore failed: ${res.exceptionOrNull()?.message}"
            android.widget.Toast.makeText(ctx, msg, android.widget.Toast.LENGTH_LONG).show()
        }
    }
    Text(
        "BACKUP & RESTORE",
        color = AppAccent,
        fontSize = 12.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = 1.sp,
        modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 8.dp),
    )
    Column(
        Modifier.fillMaxWidth().clickable { exportLauncher.launch("spotifusion-settings.json") }.padding(horizontal = 20.dp, vertical = 10.dp),
    ) {
        Text("Backup settings", color = Color.White, fontSize = 16.sp)
        Text("Export preferences as JSON (excludes login session and API keys)", color = Color(0xFFB3B3B3), fontSize = 12.sp)
    }
    Column(
        Modifier.fillMaxWidth().clickable { importLauncher.launch(arrayOf("application/json", "*/*")) }.padding(horizontal = 20.dp, vertical = 10.dp),
    ) {
        Text("Restore settings", color = Color.White, fontSize = 16.sp)
        Text("Import preferences from a Spotifusion JSON backup", color = Color(0xFFB3B3B3), fontSize = 12.sp)
    }
}
