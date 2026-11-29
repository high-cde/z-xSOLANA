# ZLang · ZNOTE — SPEC Fase 0 (scelte registrate)

Stato: **bozza di studio**. Nessun conio, nessuna chain, nessuna liquidità, nessun token in vendita.
Titolare: ZDOS1.3 (P.IVA 11040550961). Aggiornato: 2026-11-29. Ciò che è marcato **[DECIDE DOC]** resta aperto.

## Scelte già prese da doc
- **Nome: ZNOTE.**
- **Architettura A:** registro dei saldi tenuto da ZDOS, con impronta periodica ancorata su Solana. La strada B (vera chain PoW) è accantonata.
- **Privacy ora:** indirizzi stealth monouso, opzionali. Niente firme ad anello né importi nascosti in questa fase.
- **Bridge sì:** lock-and-mint di uno SPL wrapped 1:1. L'autorità di conio sta sul **multisig di doc**, che lo crea e lo firma lui. Nessuna chiave sul server.
- **Àncora (proposta di default, da confermare in uso):** transazione Memo su Solana firmata periodicamente da doc con Phantom. Nessuna chiave di àncora sul server.

## 1. Obiettivo
ZNOTE è una moneta «piccola» in ZLang, ancorata a Dom-Coin (L$D, mint Solana `FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP`):
- minabile su hardware vecchio o a bassa potenza (ESP32, schede tipo NerdMiner, vecchi PC/Raspberry), **solo hardware di proprietà di chi mina**;
- ledger leggero (nessuna chain da GB: pochi MB, con potatura);
- idee prese da CryptoNote (indirizzi stealth) e da Lightning (pagamenti istantanei, solo dopo i test);
- scambiabile con L$D, $DSN (xZDOS) e VELVET tramite zswap, passando da un token wrapped su Solana, solo dopo test e ok espliciti.
Logo: Z verde fluo (#39FF14) su nero (`logo.svg`, `logo-512.png`).

Onestà di base: una moneta minata su dispositivi da pochi euro **non ha valore intrinseco**. Il valore, se mai ci sarà, dipende solo da chi la usa. Nessuna promessa di resa, nessun «farm/APY» per questa moneta.

## 2. Nome: ZNOTE
Scelto da doc il 29 novembre 2026. Omaggio a CryptoNote; evoca anche una nota/banconota. Resta da fare una ricerca marchi e ticker (EUIPO, CoinGecko, Solscan) prima di qualsiasi uso pubblico del nome come marchio o ticker. Evitare «Zcash», «ZEC», «Duino» e «Monero» in descrizione e materiali: sono marchi altrui. Le proposte scartate erano ZUCO e ZLITE.

## 3. Consenso: architettura A (scelta)
**Registro stile Duino + àncora su Solana.**
- Un server ZDOS assegna il lavoro, il minatore cerca un nonce (hash tipo DUCO-S1, SHA-1, adatto a MCU) e invia lo share; il server verifica (1 hash) e accredita. I saldi stanno in un database, non in una blockchain.
- Difficoltà **per classe di dispositivo** (AVR / ESP / PC) e adattiva sul singolo minatore, così un ESP32 e un PC non competono sulla stessa scala.
- Anti-farm: un wallet SIWS (zdos-firma) = un account; tetto di premi per wallet/giorno e per dispositivo; limite per IP/ASN; share troppo veloci = scartati; il firmware dichiara il tipo ma non è verificabile, quindi i tetti contano più della dichiarazione.
- Limite onesto: **ZDOS è custode del registro** (fiducia centralizzata). Va detto chiaramente agli utenti.
- Compatibilità con i miner Duino esistenti: il protocollo è pubblico (job/nonce via TCP), ma va **verificato sul repo ufficiale** prima di promettere compatibilità; i miner NerdMiner standard cercano Bitcoin e non funzionano su questo server senza un firmware adattato.

**Àncora su Solana, senza chiave sul server (default).**
Ogni epoca il server calcola la radice Merkle dei saldi e il numero d'epoca, e li rende pubblici (pagina o strumento). Doc firma da Phantom una transazione Memo su Solana che contiene quell'hash. Serve a **provare che il registro non è stato riscritto**, non a renderlo decentralizzato. Se doc non firma per un periodo, il registro continua a funzionare ma la catena pubblica delle àncore si interrompe: è un limite onesto, preferibile a una chiave calda sul VPS. Cadenza (ora, giorno, altro): **[DECIDE DOC]**. Una chiave automatica sul server è esclusa.

**Strada B (accantonata):** una vera chain PoW leggera. Con pochi minatori e hardware debole sarebbe attaccabile al 51%. Si potrà rivalutare solo molto più avanti.

## 4. Ledger leggero e potatura
- Modello a conti (non UTXO): tabella saldi + radice Merkle sparsa.
- Snapshot per epoca; la storia più vecchia di N epoche si elimina dai nodi, resta l'hash ancorato su Solana.
- Il client tiene solo intestazione epoca e la propria prova Merkle. Ordine di grandezza: pochi MB. Numeri reali solo dopo il prototipo.

## 5. Privacy
- In questa fase: **indirizzi stealth monouso, opzionali**, derivati da chiavi ed25519 (scambio Diffie-Hellman), come in CryptoNote. Chi non li attiva usa l'indirizzo ordinario.
- I saldi restano visibili al server del registro: lo stealth nasconde il destinatario agli altri utenti, non a ZDOS.
- Firme ad anello e importi nascosti: non in questa fase (costosi e non leggeri).
- Limiti legali **[verificare con un consulente]**: le norme antiriciclaggio UE (regolamento AMLR) vietano ai prestatori di servizi cripto di gestire monete che nascondono l'identità, con applicazione dal 2027; gli exchange le delistano. Bridge e swap verso Solana aumentano il rischio. Per un servizio di custodia/scambio serve valutare l'iscrizione come VASP (OAM, Italia) e MiCA. Non è un parere legale.
- Nessun annuncio come «anonima» o «non tracciabile».

## 6. Pagamenti istantanei (concetto)
- Fase 1: i trasferimenti dentro il registro ZDOS sono già immediati (voci di database, firmate dal wallet).
- Fase 2: canali di pagamento stile Lightning (due parti bloccano un saldo, scambiano aggiornamenti firmati offline, chiusura con l'ultimo stato; HTLC per instradare). Complesso e con rischi di perdita se un lato è offline: prototipo prima, mai su fondi reali senza audit.

## 7. Bridge e swap
- Disegno scelto: **lock-and-mint**. Si blocca ZNOTE nel registro, si conia uno SPL wrapped su Solana (nome provvisorio `wZNOTE`), 1:1. Per tornare: burn dello SPL, sblocco nel registro.
- Invarianti: supply wrapped ≤ importo bloccato; pagina pubblica di prova delle riserve; tetto massimo iniziale basso.
- Custodia: l'autorità di conio **non** sta sul server. Sta su un **multisig di doc** (es. Squads). Doc lo crea e firma lui, a mano, ogni operazione di conio o bruciatura. Il bridge è quindi lento ma senza chiavi calde. **Nessun agente crea il multisig o il mint al posto di doc.**
- I bridge sono tra i bersagli più colpiti nel settore. Partire con tetti piccoli, pausa di emergenza, nessuna liquidità finché il bridge non è provato.
- Swap: lo SPL wrapped si scambia in zswap con L$D, $DSN, VELVET. Creare una pool richiede capitale di doc e comporta perdita impermanente: **solo dopo ok esplicito**. Nessun prezzo promesso.
- Ruolo di L$D oltre all'àncora e allo swap (es. saldo minimo anti-spam per accreditare premi): **[DECIDE DOC]**.

## 8. Emissione **[DECIDE DOC]**: segnaposto, nessun numero deciso
- Supply massima: `TBD`
- Premio per share / per epoca: `TBD`
- Halving o curva: `TBD`
- Pre-mine / riserva ZDOS: `TBD` (se c'è, dichiarata e con vesting pubblico)
- Commissioni: `TBD`
Regole fisse: nessuna distribuzione finta, nessun wash trading, niente premi gonfiati; soglie K.I.R.A. invariate; emissionsLive=false finché doc non dice altrimenti.

## 9. Regole sul mining
- Si mina **solo con hardware di chi lo sceglie**, con firmware aperto e opt-in.
- **Mai** sul VPS Contabo. **Mai** nel browser o sul telefono dei visitatori. **Mai** nell'app Play (la policy Google vieta il mining sul dispositivo).
- Niente script nascosti, niente miner in pagine web.

## 10. Rischi principali
1. Custodia centralizzata del registro: perdita o attacco = perdita dei saldi.
2. Bridge: hack, errori di conio, chiavi del multisig.
3. Legale/fiscale: privacy, VASP/MiCA, vendita di token (qui **nessuna vendita**).
4. Farm e bot: il PoW leggero è facile da replicare con migliaia di dispositivi o VM.
5. Valore nullo: la moneta può restare senza mercato; nessuna garanzia.
6. Marchi: il nome ZNOTE e i riferimenti a CryptoNote, Duino, Zcash, Monero.
7. Tempo: un solo manutentore, risorse limitate; le àncore dipendono dalle firme manuali di doc.

## 11. Roadmap (aggiornata alle scelte)
- **Fase 0 (qui):** spec, logo, pagina «in sviluppo» con il nome ZNOTE. Nessun conio, nessun token in vendita.
- **Fase 1:** prototipo locale (server job + miner di prova su ESP32 di doc), indirizzi monouso opzionali in bozza, testnet interna, nessun valore.
- **Fase 2:** àncora Memo su devnet Solana firmata da doc con Phantom, wallet SIWS, tetti anti-farm, test pubblico senza premi reali.
- **Fase 3:** mint wrapped (`wZNOTE`) su devnet e bridge lock-and-mint con tetti bassi; ogni conio o bruciatura la firma doc sul suo multisig. Il mint e il multisig li crea doc, non il server.
- **Fase 4 (solo con ok di doc, numeri di emissione e parere legale):** eventuale mainnet e pool in zswap.

## 12. Decisioni ancora aperte per doc
1. Numeri di emissione (§8): supply, premio, curva, eventuale riserva, commissioni.
2. Cadenza delle àncore Memo (ogni ora, ogni giorno, altro) e conferma del default «firma da Phantom, nessuna chiave sul server».
3. Ruolo di L$D: solo coppia di scambio, o anche identità/anti-spam per i premi.
4. Ricerca marchi e ticker per ZNOTE, e parere legale su privacy, VASP/MiCA, prima di qualsiasi uso pubblico o bridge verso fondi reali.
