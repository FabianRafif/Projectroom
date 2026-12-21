import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'id.projekroom.app',
  appName: 'ProjekRoom',
  webDir: 'android-www',
  server: {
    url: process.env.CAPACITOR_SERVER_URL || 'https://projectroomid.vercel.app',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
