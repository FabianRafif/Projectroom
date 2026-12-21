import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'id.projekroom.app',
  appName: 'ProjekRoom',
  webDir: 'android-www',
  server: {
    // 10.0.2.2 adalah localhost komputer Anda jika dibuka dari Android Emulator.
    // Jika testing di HP fisik via Wi-Fi yang sama, ganti dengan IP laptop Anda (misal http://192.168.1.10:3000)
    // atau ganti dengan URL hosting online Anda saat produksi.
    url: process.env.CAPACITOR_SERVER_URL || 'http://10.0.2.2:3000',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
