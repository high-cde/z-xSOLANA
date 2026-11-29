# ZLang · moneta minabile leggera — SPEC Fase 0

Stato: **bozza di studio**. Nessun conio, nessuna chain, nessuna liquidità, nessun token in vendita.
Titolare: ZDOS1.3 (P.IVA 11040550961). Data: 2026-11-29. Tutto ciò che è marcato **[DECIDE DOC]** è una decisione aperta.

## 1. Obiettivo
Una moneta «piccola» in ZLang, ancorata a Dom-Coin (L$D, mint Solana `FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP`):
- minabile su hardware vecchio o a bassa potenza (ESP32, schede tipo NerdMiner, vecchi PC/Raspberry), **solo hardware di proprietà di chi mina**;
- ledger leggero (nessuna chain da GB: pochi MB, con potatura);
- idee prese da CryptoNote (indirizzi stealth, firme ad anello) e da Lightning (pagamenti istantanei);
- scambiabile con L$D, $DSN (xZDOS) e VELVET tramite zswap, passando da un token wrapped su Solana.
Logo: Z verde fluo (#39FF14) su nero (`logo.svg`, `logo-512.png`).

Onestà di base: una moneta minata su dispositivi da pochi euro **non ha valore intrinseco**. Il valore, se mai ci sarà, dipende solo da chi la usa. Nessuna promessa di resa, nessun «farm/APY» per questa moneta.

## 2. Nome (3 proposte) **[DECIDE DOC]**
1. **ZUCO**: Z + «duco», richiama l'idea Duino senza usarne nome e logo (da non confondere con DUCO).
2. **ZLITE**: «lite/lightning», chiaro sul punto di forza (leggera, istantanea).
3. **ZNOTE**: omaggio a CryptoNote, ma sa di nota/banconota; rischio confusione con altri progetti «Note».
Prima di scegliere: ricerca marchi/ticker (EUIPO, CoinGecko, Solscan). Evitare «Zcash», «ZEC», «Duino» e «Monero» nel nome: marchi altrui.

## 3. Consenso: due strade
**A. Libro mastro stile Duino + àncora su Solana (consigliata per la Fase 1).**
- Come Duino-Coin: un server ZDOS assegna il lavoro, il minatore cerca un nonce (hash tipo DUCO-S1, SHA-1, adatto a MCU) e invia lo share; il server verifica (1 hash) e accredita. I saldi stanno in un database, non in una blockchain.
- Difficoltà **per classe di dispositivo** (AVR / ESP / PC) e adattiva sul singolo minatore, così un ESP32 e un PC non competono sulla stessa scala.
- Anti-farm: un wallet SIWS (zdos-firma) = un account; tetto di premi per wallet/giorno e per dispositivo; limite per IP/ASN; share troppo veloci = scartati; firmware dichiara il tipo ma non è verificabile, quindi i tetti contano più della dichiarazione.
- Àncora: ogni epoca (es. 1 h/1 giorno) si pubblica su Solana un hash (radice Merkle dei saldi + numero epoca) con una transazione Memo, collegato al programma/mint L$D. Serve a **provare che il registro non è stato riscritto**, non a renderlo decentralizzato.
- Limite onesto: **ZDOS è custode del registro** (fiducia centralizzata). Va detto chiaramente agli utenti.
- Compatibilità con i miner Duino esistenti: il protocollo è pubblico (job/nonce via TCP), ma va **verificato sul repo ufficiale** prima di promettere compatibilità; i miner NerdMiner standard cercano Bitcoin e non funzionano su questo server senza un firmware adattato.

**B. Vera PoW chain leggera (Fase 3+, da valutare).**
- Blocchi piccoli, difficoltà bassa, checkpoint periodici ancorati su Solana, potatura con snapshot di stato.
- Con pochi minatori e hardware debole la chain è **attaccabile al 51%** da chi ha una GPU o un affitto cloud. Servono nodi indipendenti, che oggi non ci sono. Costo e rischio alti, non consigliata subito.

## 4. Ledger leggero e potatura
- Modello a conti (non UTXO): tabella saldi + radice Merkle sparsa.
- Snapshot per epoca; la storia più vecchia di N epoche si elimina dai nodi, resta l'hash ancorato su Solana.
- Il client tiene solo intestazione epoca e la propria prova Merkle. Ordine di grandezza: pochi MB. Numeri reali solo dopo il prototipo.

## 5. Privacy (concetto)
- Le chiavi Solana sono ed25519: si possono derivare **indirizzi stealth monouso** (scambio Diffie-Hellman) con la stessa curva.
- Firme ad anello (CryptoNote/Monero) e importi nascosti sono costosi e non leggeri: **non in Fase 1**. Fase 1: saldi visibili al server, indirizzi stealth opzionali; Fase 2: valutare.
- Limiti legali **[verificare con un consulente]**: le norme antiriciclaggio UE (regolamento AMLR) vietano ai prestatori di servizi cripto di gestire monete che nascondono l'identità, con applicazione dal 2027; gli exchange le delistano. Bridge e swap di una moneta «privata» verso Solana aumentano il rischio. Per un servizio di custodia/scambio serve valutare l'iscrizione come VASP (OAM, Italia) e MiCA. Non è un parere legale.
- Nessun annuncio come «anonima» o «non tracciabile».

## 6. Pagamenti istantanei (concetto)
- Fase 1: i trasferimenti dentro il registro ZDOS sono già immediati (sono voci di database, firmate dal wallet).
- Fase 2: canali di pagamento stile Lightning (due parti bloccano un saldo, scambiano aggiornamenti firmati offline, chiusura con l'ultimo stato; HTLC per instradare). Complesso e con rischi di perdita se un lato è offline: prototipo prima, mai su fondi reali senza audit.

## 7. Bridge e swap con i token ZDOS
- Disegno: **lock-and-mint**. Si blocca la moneta nel registro, si conia un SPL wrapped su Solana (nome provvisorio `w<NOME>`), 1:1. Per tornare: burn dello SPL, sblocco nel registro.
- Invarianti: supply wrapped ≤ importo bloccato; pagina pubblica di prova delle riserve; tetto massimo iniziale basso.
- Custodia: l'autorità di conio **non** sta sul server. Multisig (es. Squads) firmato da doc; ogni firma è manuale, quindi il bridge è lento ma sicuro. Un'autorità automatica richiederebbe una chiave calda: **[DECIDE DOC]**, sconsigliata.
- I bridge sono tra i bersagli più colpiti nel settore. Partire con tetti piccoli, pausa di emergenza, nessuna liquidità finché il bridge non è provato.
- Swap: lo SPL wrapped si scambia in zswap con L$D, $DSN, VELVET. Creare una pool richiede capitale di doc e comporta perdita impermanente: **solo dopo ok esplicito**. Nessun prezzo promesso.
- Dom-Coin come àncora: L$D può servire come identità/anti-spam (es. wallet con L$D minimo per accreditare premi) oppure restare solo coppia di scambio **[DECIDE DOC]**.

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
2. Bridge: hack, errori di conio, chiavi.
3. Legale/fiscale: privacy, VASP/MiCA, vendita di token (qui **nessuna vendita**).
4. Farm e bot: il PoW leggero è facile da replicare con migliaia di dispositivi o VM.
5. Valore nullo: la moneta può restare senza mercato; nessuna garanzia.
6. Marchi: nome, logo, riferimenti a Duino/Zcash/Monero.
7. Tempo: un solo manutentore, risorse limitate.

## 11. Roadmap
- **Fase 0 (qui):** spec, logo, pagina «in sviluppo». Nessun conio.
- **Fase 1:** prototipo locale (server job + miner di prova su ESP32 di doc), testnet interna, nessun valore.
- **Fase 2:** àncora Memo su devnet Solana, wallet SIWS, tetti anti-farm, test pubblico senza premi reali.
- **Fase 3:** valutare wrapped SPL su devnet, poi bridge con tetti; ok di doc a ogni firma.
- **Fase 4 (solo con ok di doc e parere legale):** mainnet, eventuale pool in zswap.

## 12. Decisioni per doc
1. Nome tra ZUCO / ZLITE / ZNOTE (o altro).
2. Strada A (registro + àncora, consigliata) o B (vera chain).
3. Privacy: solo stealth opzionali ora, oppure rimandare tutto fino al parere legale.
4. Bridge: volerlo davvero e chi custodisce l'autorità di conio (multisig doc); più i numeri di emissione (§8).
