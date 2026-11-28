# App ZDOS · Dom-Coin L$D (it.xzdos.lsd)

App Android per Google Play di **ZDOS1.3** (P.IVA 11040550961): Trusted Web Activity (Bubblewrap) che apre la PWA leggera **https://x-zdos.it/app/**.

| Parte | Dove |
|---|---|
| PWA (HTML/CSS/JS, manifest, service worker, privacy) | `pwa/` → VPS `/var/www/zdos-app/` |
| Digital Asset Links | `wellknown/assetlinks.json` → `https://x-zdos.it/.well-known/assetlinks.json` |
| nginx | `nginx-zdos-app.conf` → `/etc/nginx/snippets/zdos-app.conf` (incluso in `x-zdos-unified`) |
| Progetto Android (Bubblewrap, targetSdk 36, minSdk 24) | `android/`, `twa-manifest.json` |
| Scheda Play, icona 512, grafica 1024×500, screenshot | `store/` |
| Test | `test_pwa.py`, `test_phantom.py`, `store_shots.py` |

## Sezioni
- **Pay**: collegamento Phantom (deep link `ul/v1/connect` cifrato con NaCl, oppure provider `window.phantom.solana` dentro Phantom), o indirizzo incollato. Solo lettura: saldi SOL e L$D, dati mint L$D on-chain. Nessuna firma.
- **Gioco merito**: classifica da `/api/ov-agents/leaderboard`, missioni su `/gioco/` (aperte fuori dall'app).
- **Cassa BONK**: statistiche pubbliche `api.unmineable.com/v4` in sola lettura + link esterno. Nessun mining sul telefono.
- **Swap**: link esterno a `https://swap.x-zdos.it/` (non incorporato, così l'app non è un exchange).
- **Piani**: FREE sempre; servizi social con link a `/servizi/`; ZDESK Pro e xCLOUD con link a `zdesk.x-zdos.it/?tab=pro` (la pagina /zdesk-pro/ oggi è 404) e `/xcloud/prezzi/` **solo sul web**: nell'app Play niente prezzi né link (vedi policy).

`pwa/config.json` si cambia senza ricompilare l'APK: `mascotte4` (mostra i 4 personaggi Velvet), `pagamentiAttivi`, `play.abbonamentiDigitaliLink`, `play.serviziSocialLink`.

## Build
```bash
export JAVA_HOME=/workspace/android-toolchain/jdk-17.0.21+9 ANDROID_HOME=/workspace/android-toolchain/sdk
cd android && ./gradlew bundleRelease assembleRelease
```
L'AAB esce **non firmato**. Firma con la chiave di upload del titolare (sul suo PC, mai sul server):
```bash
keytool -genkeypair -v -keystore zdos-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
jarsigner -keystore zdos-upload.jks -signedjar zdos-lsd-1.0.0.aab zdos-lsd-1.0.0-unsigned.aab upload
```
Poi in `wellknown/assetlinks.json` sostituire il fingerprint `00:00:…` con lo SHA-256 della **chiave di firma app** (Play Console → Test e release → Integrità app) e ripubblicare. Il fingerprint `2C:F0:…` è quello della chiave **debug** dell'APK di prova: toglierlo quando l'app va in produzione.
