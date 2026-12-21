// Capacitor configuration for building the TestForge by Hf Android APK from GitHub Actions.
// No extra local setup is needed: .github/workflows/build-android-apk.yml reads this file.
const config = {
  appId: 'com.hf.testforge',
  appName: 'TestForge by Hf',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#F6F8FB',
  },
};

export default config;
