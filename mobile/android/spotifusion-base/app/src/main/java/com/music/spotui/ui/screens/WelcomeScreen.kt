package com.music.spotui.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.myspoti.engine.R
import com.music.spotui.ui.components.pressable
import com.music.spotui.ui.theme.AppSans
import com.music.spotui.ui.theme.ScGrey
import com.music.spotui.ui.theme.ScPrimary
import com.music.spotui.ui.theme.ScSecondary
import com.music.spotui.ui.theme.ScTint

/**
 * 1:1 Jetpack Compose port of redretep/spotify-clone components/Login/Login.tsx & styles.ts.
 */
@Composable
fun WelcomeScreen(
    onLogin: () -> Unit,
    onCookieLogin: (String) -> Unit = {},
) {
    var showCookieDialog by remember { mutableStateOf(false) }
    var cookieInput by remember { mutableStateOf("") }
    val clipboard = LocalClipboardManager.current

    if (showCookieDialog) {
        AlertDialog(
            onDismissRequest = { showCookieDialog = false },
            containerColor = Color(0xFF1E1E1E),
            title = {
                Text(
                    text = "Sign in with sp_dc cookie",
                    color = Color.White,
                    fontFamily = AppSans,
                    fontWeight = FontWeight.Bold,
                    fontSize = 19.sp,
                )
            },
            text = {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 420.dp)
                        .verticalScroll(rememberScrollState()),
                ) {
                    Text(
                        text = "Use this if normal sign-in shows a red banner or you sign in with Google / Apple.",
                        color = Color(0xFFB3B3B3),
                        fontSize = 13.sp,
                        lineHeight = 18.sp,
                    )
                    Spacer(Modifier.height(12.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        OutlinedTextField(
                            value = cookieInput,
                            onValueChange = { cookieInput = it },
                            singleLine = true,
                            placeholder = { Text("Paste sp_dc value…", color = Color(0xFF777777), fontSize = 13.sp) },
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedTextColor = Color.White,
                                unfocusedTextColor = Color.White,
                                focusedBorderColor = ScTint,
                                unfocusedBorderColor = Color(0xFF444444),
                                cursorColor = ScTint,
                            ),
                            modifier = Modifier.weight(1f),
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "Paste",
                            color = Color.Black,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(ScTint)
                                .clickable {
                                    val text = clipboard.getText()?.text.orEmpty().trim()
                                    if (text.isNotEmpty()) cookieInput = text
                                }
                                .padding(horizontal = 14.dp, vertical = 10.dp),
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = "Stored only on this device and sent only to Spotify.",
                        color = Color(0xFF8E8E8E),
                        fontSize = 11.5.sp,
                        fontStyle = FontStyle.Italic,
                    )
                    Spacer(Modifier.height(14.dp))
                    Text(
                        text = "How to get your sp_dc cookie",
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp,
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "On PC (Chrome / Edge / Firefox):",
                        color = ScTint,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 12.5.sp,
                    )
                    Text(
                        text = "1. Open open.spotify.com and sign in normally.\n" +
                            "2. Press F12 (DevTools).\n" +
                            "3. Open Application → Cookies (Firefox: Storage → Cookies) → https://open.spotify.com.\n" +
                            "4. Find the cookie named sp_dc, copy its Value, and paste it above.",
                        color = Color(0xFFD0D0D0),
                        fontSize = 12.5.sp,
                        lineHeight = 18.sp,
                    )
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = "On Android:",
                        color = ScTint,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 12.5.sp,
                    )
                    Text(
                        text = "1. Sign into open.spotify.com in a browser that supports extensions (e.g. Firefox or Kiwi Browser) with a cookie viewer extension.\n" +
                            "2. Search for the cookie named sp_dc on open.spotify.com.\n" +
                            "3. Copy its Value and tap Paste above.\n" +
                            "4. Tip: never share your sp_dc cookie publicly — it grants access to your Spotify account.",
                        color = Color(0xFFD0D0D0),
                        fontSize = 12.5.sp,
                        lineHeight = 18.sp,
                    )
                }
            },
            confirmButton = {
                val valid = cookieInput.trim().removePrefix("sp_dc=").substringBefore(';').trim().isNotBlank()
                Text(
                    text = "Sign in",
                    color = if (valid) Color.Black else Color(0xFF777777),
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(if (valid) ScTint else Color(0xFF333333))
                        .clickable(enabled = valid) {
                            val token = cookieInput.trim()
                            showCookieDialog = false
                            cookieInput = ""
                            onCookieLogin(token)
                        }
                        .padding(horizontal = 22.dp, vertical = 10.dp),
                )
            },
            dismissButton = {
                Text(
                    text = "Cancel",
                    color = Color.White,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .border(1.dp, Color(0xFF555555), RoundedCornerShape(50))
                        .clickable { showCookieDialog = false }
                        .padding(horizontal = 20.dp, vertical = 10.dp),
                )
            },
        )
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(ScPrimary),
    ) {
        Image(
            painter = painterResource(R.drawable.sc_login_bg),
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize(),
        )
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Bottom,
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 35.dp),
        ) {
            Image(
                painter = painterResource(R.drawable.sc_logo),
                contentDescription = null,
                contentScale = ContentScale.Fit,
                modifier = Modifier
                    .size(53.dp)
                    .padding(bottom = 0.dp),
            )
            Spacer(Modifier.height(20.dp))
            Text(
                text = "Millions of Songs.\nFree on Spotify.",
                color = Color.White,
                fontFamily = AppSans,
                fontWeight = FontWeight.Bold,
                fontSize = 35.sp,
                lineHeight = 40.sp,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(25.dp))
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .fillMaxWidth()
                    .pressable(0.96f, onClick = onLogin)
                    .clip(CircleShape)
                    .background(ScTint)
                    .padding(vertical = 18.dp),
            ) {
                Text(
                    text = "Sign in",
                    color = ScSecondary,
                    fontFamily = AppSans,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 16.sp,
                    textAlign = TextAlign.Center,
                )
            }
            Spacer(Modifier.height(12.dp))
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .fillMaxWidth()
                    .pressable(0.96f) { showCookieDialog = true }
                    .clip(CircleShape)
                    .border(1.dp, Color.White.copy(alpha = 0.45f), CircleShape)
                    .padding(vertical = 15.dp),
            ) {
                Text(
                    text = "Sign in with cookie (sp_dc)",
                    color = Color.White,
                    fontFamily = AppSans,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 15.sp,
                    textAlign = TextAlign.Center,
                )
            }
            Spacer(Modifier.height(12.dp))
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(Color(0xFF2B2212).copy(alpha = 0.9f))
                    .border(1.dp, Color(0xFFFFD166).copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                    .padding(horizontal = 14.dp, vertical = 10.dp),
            ) {
                Text(
                    text = "Don't use \"Continue with Google\" — Google blocks WebView sign-in. Use email/password or sign in with cookie (sp_dc) instead.",
                    color = Color(0xFFFFD166),
                    fontFamily = AppSans,
                    fontSize = 12.sp,
                    lineHeight = 16.sp,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            Spacer(Modifier.height(10.dp))
            Text(
                text = "NOTE: You won't be sharing your credentials",
                color = ScGrey,
                fontFamily = AppSans,
                fontStyle = FontStyle.Italic,
                fontSize = 12.sp,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(90.dp))
        }
    }
}
