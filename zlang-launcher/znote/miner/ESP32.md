# ZNOTE su ESP32 · schizzo di adattamento (non ancora firmware)

Stato: bozza di studio, TESTNET. Nessun firmware pubblicato.

## Idea
L'ESP32 ha l'acceleratore SHA-256 hardware (mbedtls/`esp_sha`). Il protocollo del prototipo è semplice e adatto a un MCU:

1. `GET https://x-zdos.it/launcher/znote/api/job?wallet=<indirizzo>&device=esp32` → `seed`, `expectedHash`, `range=[0, diff*100]`.
2. Ciclo: per `n` da 0 a `range[1]` calcolare `sha256(seed + decimale(n))`; fermarsi quando coincide con `expectedHash`.
3. `POST https://x-zdos.it/launcher/znote/api/submit` con `{wallet, device:"esp32", jobId, nonce}`.
4. Il server verifica con 1 solo hash, applica tetto giornaliero e difficoltà adattiva per dispositivo.

## Note di adattamento
- **Il wallet è solo un indirizzo pubblico** scritto nella configurazione: nessuna chiave privata sul dispositivo.
- Endpoint pubblico di test (https): `https://x-zdos.it/launcher/znote/api/`. Il registro resta in ascolto solo su 127.0.0.1; nginx fa da proxy con limiti per IP. È un TESTNET: saldi azzerabili, nessun valore.
- Ciclo semplificato (pseudo-C++): `String s = seed + String(n); esp_sha(SHA2_256, s.c_str(), s.length(), out);` poi confronto esadecimale. Per velocità conviene preparare il prefisso `seed` una volta e riusare il buffer.
- Velocità reali (H/s) **da misurare** sul dispositivo; nessun numero è promesso. La classe `esp32` ha difficoltà base 1500 (≈75 000 hash attesi), da tarare sui test.
- Compatibilità con i miner Duino-Coin esistenti **non garantita**: il protocollo ZNOTE usa SHA-256 e JSON/HTTP, Duino usa SHA-1 su TCP. Serve un firmware adattato.
- Regole: solo sul proprio hardware, opt-in, firmware aperto; mai sul VPS, mai in browser o app.
