# Building the TestForge by Hf Android APK (GitHub Actions TWA)

This repository builds a signed **Trusted Web Activity (TWA)** Android APK directly in GitHub Actions so **all features work natively**:
- Google Sign-In
- AI & PDF Generation (Studio and Subject Projects)
- **App-owned notifications** (shown from **TestForge by Hf**, not Chrome — once the SHA-256 fingerprint is added below)
- Full-screen experience with zero browser address bar
- Automatic updates whenever you re-publish the app

## Steps to Build Your APK

1. **Publish** your app live in AI Studio and copy the published `https://...` URL.
2. In your GitHub repository, go to **Settings → Secrets and variables → Actions → Variables → New repository variable**:
   - Name: `APP_URL`
   - Value: your live published URL (e.g. `https://your-published-app.run.app`, no trailing path needed).
3. Push this update to GitHub (or open **Actions → Build Android APK → Run workflow**).
4. Once it turns green, download **`TestForge-by-Hf-APK`** from **Artifacts** and install `TestForge-by-Hf.apk` on your Android phone (uninstall any older test APK once first).

## One-Time Step: Make Notifications Come From **TestForge by Hf** (Not Chrome)

1. Open the finished GitHub Actions run summary and copy the **SHA-256 fingerprint** printed there.
2. Add it to `public/.well-known/assetlinks.json` (or set the server environment variable `ANDROID_SHA256_FINGERPRINTS`), then **Publish** again:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.hf.testforge",
      "sha256_cert_fingerprints": ["PASTE_YOUR_SHA256_HERE"]
    }
  }
]
```

After that, Android verifies your app ownership automatically: the top Chrome bar disappears **and** every notification displays under **TestForge by Hf** with your app icon.

## Optional Permanent Keystore Secrets (Recommended Long-Term)

The workflow caches your keystore automatically so updates install over previous versions. To make sure the keystore never expires even after long periods of inactivity, you can optionally add these GitHub Actions Secrets:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_PASSWORD`
- `ANDROID_KEY_ALIAS`
