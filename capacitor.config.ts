import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.qqreader.reader',
  appName: 'QQ Reader',
  webDir: 'dist',
  android: {
    // Page content is only inspectable in test builds, never in the real app.
    webContentsDebuggingEnabled: false,
    allowMixedContent: false,
    backgroundColor: '#121417',
  },
  plugins: {
    // Keep the page clear of the phone's status bar and gesture bar, with
    // light status-bar icons on the dark background.
    SystemBars: { insetsHandling: 'css', style: 'DARK' },
  },
};

export default config;
