import core from '@bubblewrap/core';
const { TwaManifest, TwaGenerator, ConsoleLog } = core;
import fs from 'fs';
const log = new ConsoleLog('gen');
const m = await TwaManifest.fromWebManifest('https://x-zdos.it/app/manifest.webmanifest');
Object.assign(m, {
  packageId: 'it.xzdos.lsd', host: 'x-zdos.it', name: 'ZDOS · Dom-Coin L$D', launcherName: 'ZDOS L$D',
  startUrl: '/app/?src=play', themeColor: m.themeColor, navigationColor: m.themeColor,
  appVersionName: '1.0.0', appVersionCode: 1, enableNotifications: false, fallbackType: 'customtabs',
  signingKey: { path: '/workspace/zdos-app/signing/UPLOAD-KEY-DI-DOC.keystore', alias: 'upload' },
  minSdkVersion: 24,
});
m.shortcuts = [];
fs.writeFileSync('/workspace/zdos-app/twa-manifest.json', JSON.stringify(m.toJson(), null, 2));
const gen = new TwaGenerator();
await gen.createTwaProject('/workspace/zdos-app/android', m, log);
console.log('GENERATED');
