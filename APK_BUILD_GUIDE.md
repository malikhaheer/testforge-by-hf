# Building an Android APK for TestForge by Hf

This project is ready to produce an Android APK directly from GitHub with zero local Android Studio setup.

## Option 1: Build APK with GitHub Actions (Automatic)

1. Push/sync this app to your GitHub repository.
2. *(Recommended for AI/PDF generation inside the APK)* Go to **GitHub → Settings → Secrets and variables → Actions → Variables** and add:
   - Name: `VITE_API_BASE_URL`
   - Value: your live published TestForge URL (no trailing slash, e.g. `https://your-published-app.run.app`)
3. Go to the **Actions** tab in your GitHub repository.
4. Select **Build Android APK** → click **Run workflow**.
5. Wait ~3–5 minutes for the green checkmark.
6. Scroll to **Artifacts** and download **`TestForge-by-Hf-APK`** (contains `TestForge-by-Hf-debug.apk`).
7. Install the `.apk` on your Android phone (allow "Install unknown apps" when prompted).

> **Note on Google Sign-In in Capacitor APKs:** Android WebViews sometimes restrict Google Sign-In popups. If you want seamless Google Sign-In, instant notifications, and automatic server updates without maintaining a separate Capacitor APK, use **Option 2** below.

## Option 2: Trusted Web Activity (TWA) APK via PWABuilder (Best for Google Sign-In)

Because TestForge by Hf now includes a complete `manifest.json`, service worker (`sw.js`), and 192px/512px/maskable PNG icons:

1. Publish your app live first.
2. Open [pwabuilder.com](https://www.pwabuilder.com/) and paste your live published URL.
3. Click **Package for stores → Android → Generate Package**.
4. Download the zip containing your signed `.apk` (and `.aab` for Google Play Store).
5. Everything—Google Sign-In, Firebase live notifications, PDF uploads, and future updates—works automatically.
