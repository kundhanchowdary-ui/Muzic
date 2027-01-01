# Building Android APK & iPhone IPA

## Android APK (Requires JDK 21 + Android SDK)
```bash
cd mobile/android/opentune-base
./gradlew assembleRelease
```
Output APK: `app/build/outputs/apk/release/` (or `./gradlew assembleDebug` for quick sideloading).

## iPhone / iPad IPA (Requires macOS + Xcode)
Open `mobile/ios/` (`xcodegen generate`), archive as `.ipa`, and distribute for **SideStore** or **AltStore**. Note: iPhones cannot install Android `.apk` files; users without a sideload installer can open the hosted web player in Safari and tap **Share → Add to Home Screen**.
