# ProDialer

**Application ID:** `com.prodialer`  
**Development:** Khandaker Sabbir Hossain ([www.khandakersabbir.com](https://www.khandakersabbir.com))  
**Website:** [https://prodialer.ai.studio](https://prodialer.ai.studio)

## Build Android APK Automatically with GitHub Actions

1. Push/Sync this repository to your GitHub account.
2. Open your repository on GitHub and click the **Actions** tab.
3. Select **Build ProDialer Android APK** (runs automatically on every push to `main`/`master`, or click **Run workflow**).
4. Once the build completes (green checkmark), scroll down to **Artifacts** and download **`ProDialer-Android-APK`**.
5. Extract the ZIP file on your Android phone and tap **`ProDialer-debug.apk`** to install.

## Install Directly as a Phone App (PWA)

- **Android (Chrome):** Open [https://prodialer.ai.studio](https://prodialer.ai.studio), tap **Settings → Install App** (or Chrome menu `⋮` → **Install app**).
- **iPhone (Safari):** Open the link, tap **Share** → **Add to Home Screen**.

## Native Kotlin / Jetpack Compose Source Blueprint

Inside the app, open **Android Code** (from the sidebar or Settings footer) for the complete 10-phase MVVM + Clean Architecture blueprint (`com.prodialer`, AGP 8.9.2, Kotlin 2.0.21, Compose BOM 2025.02.00, Room, Hilt, Keystore, TelecomManager, `DefaultDialerManager`, and multi-SIP session/failover modules).
