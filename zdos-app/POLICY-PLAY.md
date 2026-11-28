# Google Play: verifica policy per l'app ZDOS · Dom-Coin L$D
Controllo fatto il 28/11/2026 sulle pagine ufficiali Play Console Help (fonti in fondo a ogni punto).

## 1. Contenuti sessuali → OurVelvet 18+, Club e Creator 18+ ESCLUSI
Play non ammette app che contengono o promuovono contenuti sessuali. Tra le violazioni elencate c'è anche «contenuto che raffigura o funge da **ausilio sessuale**, guide sessuali, temi sessuali illegali e **fetish**», e parole adulte nella scheda o nell'app.
- Nell'app non c'è nessun link a OurVelvet 18+, Club o Creator 18+.
- **Rischio da decidere:** i 4 personaggi (Mr. Paddle, Miss Wand, Lady Whip, Twin Cuffs) sono disegnati come oggetti del piacere. Nell'app sono mascotte innocue (niente animazioni allusive, ruoli neutri), ma un revisore potrebbe comunque considerarli «raffigurazione di ausili sessuali/fetish». Si spengono senza nuovo APK con `"mascotte4": false` in `/app/config.json`. Consiglio per la prima revisione: spegnerli e usare la grafica in evidenza con i soli robottini.
- La chat IA dei personaggi (/gioco/) si apre fuori dall'app; se in futuro va dentro, si applica anche la policy sui contenuti generati dall'IA.
Fonte: https://support.google.com/googleplay/android-developer/answer/9878810

## 2. Mining sul dispositivo → VIETATO, rispettato
«Non consentiamo app che minano criptovalute sui dispositivi. Consentiamo app che gestiscono da remoto il mining.» L'app mostra la cassa BONK solo in lettura (API pubblica unMineable) e un link esterno; nessun comando xmrig, nessun uso di CPU.
Fonte: https://support.google.com/googleplay/android-developer/answer/13607354

## 3. Pagamenti
- Acquisti in app di funzioni, contenuti digitali, **abbonamenti** e **software/servizi cloud** («data storage, business productivity software») devono usare **Google Play Billing**. Vietato portare l'utente a un altro metodo di pagamento con link, pulsanti, webview o testi che invitano a comprare fuori.
- Esenti: beni fisici e servizi fisici. Esenti anche beni/servizi digitali **consumati solo fuori dall'app** («web-only content never consumed in the app; apps that manage cloud service platforms but don't provide access to that cloud storage in-app»), ma resta il divieto di linkare il pagamento se non si è nei programmi alternativi.
- Punti premio guadagnati (punti merito) si possono dare senza Play Billing, purché non si vendano.
- SEE (Italia): dal 4/6/2026 il programma «External offers» permette di linkare offerte esterne con commissione Google (10% abbonamenti, 20% altro, 1,20 € per installazione), serve account business, iscrizione e integrazione delle External Offers API (Play Billing 8.2.1+), non fattibile in una TWA semplice senza codice nativo aggiuntivo.

Scelte fatte nell'app:
| Piano | Nell'app Play | Motivo |
|---|---|---|
| ZDESK Pro (4/9/79 €) | niente prezzi né link, solo «in questa app non si acquista; se hai un piano attivo lo trovi nel tuo account» | abbonamento digitale → Play Billing o programma SEE |
| xCLOUD (12/33/79 €) | come ZDESK Pro | software cloud citato esplicitamente fra i casi Play Billing |
| Servizi social (149–990 €, grafiche 120 €) | listino + link a /servizi/ nel browser | servizio professionale svolto da persone fuori dall'app; **zona grigia**: se Google lo considera «servizio digitale» basta `"serviziSocialLink": false` |
| Versione web /app/ nel browser | tutti i link ai Payment Link Stripe | fuori da Play non si applica |
Google Pay: Stripe Checkout nel browser lo offre già; nell'app non serve.
Fonti: https://support.google.com/googleplay/android-developer/answer/9858738 · https://support.google.com/googleplay/android-developer/answer/10281818 · https://support.google.com/googleplay/android-developer/answer/14372887 · https://support.google.com/googleplay/android-developer/answer/14659200

## 4. Cripto: wallet, exchange, token
- L'app **non** è un wallet (non tiene chiavi, solo lettura indirizzo pubblico) e **non** è un exchange (lo swap è un sito esterno). Va comunque compilata la **dichiarazione Funzionalità finanziarie** (App content) rispondendo di conseguenza.
- Se un giorno l'app tenesse chiavi o facesse swap dentro: per wallet/exchange servono licenze per Paese. Elenco attuale: Bahrain (CBB), Canada (FINTRAC), Hong Kong (SFC/VATP; wallet non richiesto), Indonesia (OJK), Israele (CMISA o Banca d'Israele), Giappone (FSA), Filippine (BSP), Sudafrica (FSCA), Corea del Sud (KoFIU VASP), Thailandia (SEC), Emirati (FSRA/VARA/DFSA/CMA), Regno Unito (FCA), USA (FinCEN MSB + money transmitter statali o banca), **Unione Europea (Italia compresa) autorizzazione CASP MiCA**, da luglio 2026 anche Liechtenstein, Islanda, Norvegia. Opzioni senza licenza nel modulo: «wallet non-custodial», «nessun acquisto/detenzione/scambio in quel Paese con geo-blocco», esenzione di legge documentata.
- Se l'app vendesse o facesse guadagnare **token** (asset digitali tokenizzati) va dichiarato e non si possono promuovere guadagni. I punti merito non sono token: va mantenuto così.
Fonti: https://support.google.com/googleplay/android-developer/answer/16329703 · https://support.google.com/googleplay/android-developer/answer/13607354 · https://support.google.com/googleplay/android-developer/answer/13849271

## 5. Requisiti tecnici e account
- Target API: dal 31/8/2026 nuove app su **Android 16 (API 36)**: il progetto è targetSdk 36. Fonte: https://support.google.com/googleplay/android-developer/answer/11926878
- Account sviluppatore 25 USD. Account **organizzazione** (consigliato, intestato a ZDOS1.3) richiede il numero **D-U-N-S** gratuito (fino a 30 giorni). Account **personale** creato dopo il 13/11/2023: test chiuso con **12 tester per 14 giorni** prima della produzione, e mostrerebbe il nome personale. Fonti: https://support.google.com/googleplay/android-developer/answer/13628312 · https://support.google.com/googleplay/android-developer/answer/14151465
