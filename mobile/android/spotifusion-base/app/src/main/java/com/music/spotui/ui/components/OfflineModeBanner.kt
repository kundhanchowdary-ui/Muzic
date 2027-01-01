package com.music.spotui.ui.components

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.WifiOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.navigation.NavController
import com.music.spotui.data.offline.OfflineStore
import com.music.spotui.data.DataSaver
import com.music.spotui.di.Graph
import com.music.spotui.ui.navigation.PlayerSheet
import com.music.spotui.ui.navigation.Routes
import com.music.spotui.ui.theme.AppAccent

object OfflineModeState {
    var hasInternet by mutableStateOf(runCatching { OfflineStore.isOnline(Graph.app) }.getOrDefault(true))
    var bannerDismissed by mutableStateOf(false)
    var modalOpen by mutableStateOf(false)

    val isOffline: Boolean
        get() = DataSaver.active || !hasInternet

    fun triggerOfflineModal() {
        modalOpen = true
    }
}

@Composable
fun ObserveOfflineConnectivity() {
    val context = LocalContext.current
    val dataSaverOn = DataSaver.active

    DisposableEffect(context) {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        fun checkNow(): Boolean = runCatching { OfflineStore.isOnline(context) }.getOrDefault(true)
        OfflineModeState.hasInternet = checkNow()

        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                OfflineModeState.hasInternet = checkNow()
            }
            override fun onLost(network: Network) {
                OfflineModeState.hasInternet = checkNow()
            }
            override fun onCapabilitiesChanged(network: Network, networkCapabilities: NetworkCapabilities) {
                OfflineModeState.hasInternet =
                    networkCapabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                    networkCapabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            }
        }
        runCatching {
            val req = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build()
            cm?.registerNetworkCallback(req, callback)
        }
        onDispose {
            runCatching { cm?.unregisterNetworkCallback(callback) }
        }
    }

    val offline = dataSaverOn || !OfflineModeState.hasInternet
    LaunchedEffect(offline) {
        if (!offline) {
            OfflineModeState.bannerDismissed = false
        }
    }
}

@Composable
fun OfflineModeBottomBanner() {
    ObserveOfflineConnectivity()
    val visible = OfflineModeState.isOffline && !OfflineModeState.bannerDismissed
    AnimatedVisibility(
        visible = visible,
        enter = expandVertically() + fadeIn(),
        exit = shrinkVertically() + fadeOut(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
            modifier = Modifier
                .fillMaxWidth()
                .background(Color(0xFF1F1F1F))
                .padding(horizontal = 16.dp, vertical = 4.dp),
        ) {
            Icon(
                imageVector = Icons.Default.WifiOff,
                contentDescription = null,
                tint = Color(0xFFB3B3B3),
                modifier = Modifier.size(14.dp),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                text = "Offline Mode",
                color = Color.White,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                modifier = Modifier.weight(1f),
            )
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .size(22.dp)
                    .clip(CircleShape)
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                    ) { OfflineModeState.bannerDismissed = true },
            ) {
                Icon(
                    imageVector = Icons.Default.Close,
                    contentDescription = "Dismiss offline banner",
                    tint = Color(0xFFB3B3B3),
                    modifier = Modifier.size(14.dp),
                )
            }
        }
    }
}

@Composable
fun OfflineModeDialog(navController: NavController) {
    if (!OfflineModeState.modalOpen) return

    Dialog(onDismissRequest = { OfflineModeState.modalOpen = false }) {
        Surface(
            shape = RoundedCornerShape(16.dp),
            color = Color(0xFF282828),
            tonalElevation = 8.dp,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.padding(horizontal = 24.dp, vertical = 22.dp),
            ) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .size(48.dp)
                        .clip(CircleShape)
                        .background(Color.White.copy(alpha = 0.08f)),
                ) {
                    Icon(
                        imageVector = Icons.Default.WifiOff,
                        contentDescription = null,
                        tint = AppAccent,
                        modifier = Modifier.size(24.dp),
                    )
                }
                Spacer(Modifier.height(14.dp))
                Text(
                    text = if (DataSaver.active) "Offline Mode is on" else "No internet connection",
                    color = Color.White,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    text = "Offline mode is on or you have no internet. Only downloaded or cached tracks can be played right now.",
                    color = Color(0xFFB3B3B3),
                    fontSize = 14.sp,
                    textAlign = TextAlign.Center,
                    lineHeight = 19.sp,
                )
                Spacer(Modifier.height(20.dp))
                Button(
                    onClick = {
                        OfflineModeState.modalOpen = false
                        PlayerSheet.close()
                        runCatching {
                            navController.navigate(Routes.Downloads.route) { launchSingleTop = true }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = AppAccent,
                        contentColor = Color.Black,
                    ),
                    shape = RoundedCornerShape(50),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "Go to Downloads",
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp,
                    )
                }
                Spacer(Modifier.height(4.dp))
                TextButton(
                    onClick = { OfflineModeState.modalOpen = false },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "Dismiss",
                        color = Color.White,
                        fontSize = 14.sp,
                    )
                }
            }
        }
    }
}
