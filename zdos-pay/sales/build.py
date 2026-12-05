#!/usr/bin/env python3
# Genera le pagine di vendita statiche. Nessun link a contenuti 18+. © 2026 ZDOS1.3
import os, html
OUT = os.environ.get("OUT", "out")
NAV = [("/servizi/", "Servizi social"), ("/xcloud/prezzi/", "xCLOUD"), ("/merito/verifica/", "Verifica metodo"), ("/legale/rimborsi/", "Rimborsi")]
def page(path, title, desc, body, current=None, noindex=False, extra=""):
    nav = "".join('<a href="%s"%s>%s</a>' % (h, ' aria-current="page"' if h == current else "", t) for h, t in NAV)
    doc = f'''<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{html.escape(title)} · ZDOS1.3</title>
<meta name="description" content="{html.escape(desc)}">
<meta name="robots" content="{'noindex' if noindex else 'index,follow'}">
<meta name="theme-color" content="#fbf9ff">
<link rel="canonical" href="https://x-zdos.it{path}">
<link rel="preload" href="/assets/fonts/SpaceGrotesk-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/fonts/fonts.css">
<link rel="stylesheet" href="/pagamenti/assets/sales.css?v=2">
</head>
<body>
<a class="skip" href="#main">Vai al contenuto</a>
<header class="top"><div class="wrap"><a class="brand" href="/servizi/"><i>Z</i><span>ZDOS1.3 Servizi</span></a><nav class="main" aria-label="Pagine">{nav}</nav></div></header>
<main id="main" class="wrap">
{body}
</main>
<footer><div class="wrap">
<div><b>ZDOS1.3</b> · P.IVA 11040550961 · <span data-contact>contatto: indirizzo email in arrivo</span></div>
<div class="l"><a href="/legale/termini/">Termini di servizio</a><a href="/legale/privacy/">Privacy</a><a href="/legale/rimborsi/">Rimborsi e recesso</a></div>
<p class="small">Informazioni a scopo commerciale e informativo. Nessuna promessa di risultati o di rendimento.</p>
</div></footer>
<script src="/pagamenti/assets/sales.js?v=2" defer></script>
{extra}
</body>
</html>
'''
    d = os.path.join(OUT, path.strip("/"))
    os.makedirs(d, exist_ok=True)
    open(os.path.join(d, "index.html"), "w", encoding="utf-8").write(doc)

def btn(pid, label="Scegli"):
    return f'<a class="btn push" data-pay="{pid}" data-label="{label}" aria-disabled="true" role="button">In arrivo</a>'

# ---------------- SERVIZI SOCIAL ----------------
servizi = f'''
<section class="hero">
<h1>Servizi social <span>veri</span>, fatti da persone e strumenti seri</h1>
<p>Gestione dei profili, contenuti, grafiche e report per aziende e professionisti, su tutti i principali social. Ogni testo e ogni pubblicazione passano da una persona e dal tuo ok.</p>
</section>
<p class="notice" role="note">Prezzi in euro, <b>IVA esclusa</b>. I pagamenti sono gestiti da Stripe, su pagina sicura: i dati della carta non passano da noi.</p>
<section aria-labelledby="h-list"><h2 id="h-list">Listino</h2>
<div class="grid c2">
<article class="card"><h3>Audit profili e strategia</h3><div class="price">149 € <small>una tantum, 1 canale</small></div>
<ul class="f"><li>Analisi di profilo, contenuti e coerenza</li><li>Piano a 30 giorni con priorità</li><li>Documento PDF, consegna in 5 giorni lavorativi</li></ul>
<p class="small">Fino a 3 canali: 290 € su richiesta.</p>{btn("social_audit","Acquista l’audit")}</article>
<article class="card"><h3>Gestione Base</h3><div class="price">290 € <small>al mese</small></div>
<ul class="f"><li>1 canale</li><li>12 contenuti al mese (calendario e testi)</li><li>Pubblicazione dopo il tuo ok</li><li>Risposte ai commenti con il tuo ok</li><li>Report mensile</li></ul>{btn("social_base","Scegli Base")}</article>
<article class="card hl"><h3>Gestione Plus</h3><div class="price">590 € <small>al mese</small></div>
<ul class="f"><li>Fino a 3 canali</li><li>20 contenuti e 6 grafiche al mese</li><li>Pubblicazione e commenti con il tuo ok</li><li>Report mensile e call di 30 minuti</li></ul>{btn("social_plus","Scegli Plus")}</article>
<article class="card"><h3>Gestione Pro</h3><div class="price">990 € <small>al mese</small></div>
<ul class="f"><li>Fino a 5 canali</li><li>30 contenuti e 12 grafiche al mese</li><li>Pubblicazione e commenti con il tuo ok</li><li>Report mensile e call di 45 minuti</li></ul>{btn("social_pro","Scegli Pro")}</article>
<article class="card"><h3>Pacchetto grafiche</h3><div class="price">120 € <small>per 10 grafiche</small></div>
<ul class="f"><li>Formati adatti al canale (feed, storie)</li><li>Un giro di modifiche incluso</li></ul>{btn("social_grafiche","Acquista le grafiche")}</article>
<article class="card"><h3>Ads gestite</h3><div class="price">15 % <small>della spesa, minimo 250 € al mese</small></div>
<ul class="f"><li>Impostazione, monitoraggio e report</li><li>Il budget pubblicitario lo paghi tu, direttamente alla piattaforma, dal tuo account</li></ul>
<p class="small push">Si attiva su preventivo, dopo un colloquio. Non si acquista da questa pagina.</p></article>
</div></section>
<section><h2>Come lavoriamo (e i nostri limiti)</h2>
<ul class="f"><li>Prendiamo <b>al massimo 5 clienti di gestione alla volta</b>; oltre, lista d’attesa.</li><li>Avvio entro 7 giorni dall’ordine. Se la persona incaricata non è disponibile, il servizio non parte: niente pubblicazioni automatiche.</li><li>Gli strumenti di intelligenza artificiale preparano le bozze; <b>le approva una persona</b>, poi le approvi tu.</li><li>Lavoriamo dagli account del cliente, con accessi che il cliente può revocare in ogni momento.</li><li>Il report usa solo dati reali dei canali e delle statistiche che ci fornisci. Nessun numero inventato.</li></ul></section>
<section><h2>Cosa non facciamo</h2>
<ul class="f no"><li>Follower, like, visualizzazioni o commenti comprati o generati da bot.</li><li>Follow/unfollow automatici, gruppi di engagement falsi, recensioni false.</li><li>Raccolta automatica di profili (scraping) e messaggi diretti non richiesti.</li><li>Promesse di risultati, come «+10.000 follower» o «vendite garantite».</li></ul>
<p class="small">I risultati dipendono da contenuti, settore, budget e piattaforma: non possiamo garantirli.</p></section>
<section><h2>Pagamento, rinnovo e disdetta</h2>
<p>Le gestioni mensili si rinnovano ogni mese e si disdicono prima del rinnovo successivo, come spiegato in <a href="/legale/rimborsi/">Rimborsi e recesso</a>. Le fatture sono intestate a ZDOS1.3; per la fattura servono i dati fiscali dell’azienda, da inviare dopo l’ordine.</p></section>
'''
page("/servizi/", "Servizi social", "Gestione profili, contenuti, grafiche e report social veri: listino in euro, limiti dichiarati, nessun follower comprato.", servizi, "/servizi/")

# ---------------- XCLOUD ----------------
xcloud = f'''
<section class="hero">
<h1>xCLOUD <span>by ZDOS</span>: prezzi</h1>
<p>Il gestionale per piccole aziende: anagrafica, presenze, turni e documenti di lavoro. Accesso anticipato a prezzo scontato, con prova di 14 giorni.</p>
</section>
<p class="notice" role="note"><b>Stato onesto del prodotto.</b> Oggi xCLOUD funziona nel browser: i dati restano sul tuo dispositivo e non sono ancora sincronizzati nel cloud. Account con sincronizzazione, più utenti con ruoli e backup sono in sviluppo e arrivano per gradi. L’accesso anticipato include l’app com’è oggi e tutte le novità man mano che escono.</p>
<p class="notice ok" role="note">Prezzi in euro al mese, <b>IVA esclusa</b>. <b>Prova gratuita di 14 giorni.</b> Il prezzo scontato vale per i primi 6 mesi, poi si passa al listino pieno con avviso scritto almeno 30 giorni prima. Disdici quando vuoi prima del rinnovo.</p>
<section aria-labelledby="h-piani"><h2 id="h-piani">Piani</h2>
<div class="grid c3">
<article class="card"><h3>Starter</h3><div class="price">12 € <small>al mese</small></div><div class="was">accesso anticipato · poi <s>19 €</s> listino pieno 19 €</div>
<ul class="f"><li>1 azienda, 5 dipendenti, 1 utente</li><li>Anagrafica dipendenti</li><li>Presenze con esportazione CSV per il consulente</li><li>Bozze di documenti di lavoro</li><li class="soon">In arrivo: backup dei dati</li></ul>{btn("xcloud_starter","Prova 14 giorni")}</article>
<article class="card hl"><h3>Pro</h3><div class="price">33 € <small>al mese</small></div><div class="was">accesso anticipato · poi listino pieno 49 €</div>
<ul class="f"><li>3 aziende, 25 dipendenti, 5 utenti</li><li>Tutto Starter</li><li>Turni e lavori</li><li class="soon">In arrivo: ruoli (admin, capo, dipendente) e sincronizzazione cloud</li></ul>{btn("xcloud_pro","Scegli Pro")}</article>
<article class="card"><h3>Business</h3><div class="price">79 € <small>al mese</small></div><div class="was">accesso anticipato · poi listino pieno 119 €</div>
<ul class="f"><li>10 aziende, 100 dipendenti, 20 utenti</li><li>Tutto Pro</li><li>Assistenza prioritaria: risposta entro 1 giorno lavorativo</li><li>Onboarding guidato di 1 ora</li><li class="soon">In arrivo: registro attività condiviso</li></ul>{btn("xcloud_business","Scegli Business")}</article>
</div>
<p class="small">«In arrivo» indica funzioni non ancora disponibili: non fanno parte di ciò che acquisti oggi, ma si aggiungono al tuo piano quando escono. I limiti di aziende, dipendenti e utenti si applicano man mano che le funzioni multiutente diventano disponibili.</p>
</section>
<section><h2>Listino pieno a confronto</h2><div class="tbl"><table>
<tr><th>Piano</th><th>Accesso anticipato (primi 6 mesi)</th><th>Listino pieno</th></tr>
<tr><td>Starter</td><td>12 € al mese</td><td>19 € al mese</td></tr>
<tr><td>Pro</td><td>33 € al mese</td><td>49 € al mese</td></tr>
<tr><td>Business</td><td>79 € al mese</td><td>119 € al mese</td></tr></table></div></section>
<section><h2>Cosa non è xCLOUD, oggi</h2>
<ul class="f"><li>Non emette fatture elettroniche valide verso il Sistema di Interscambio: prepara bozze di documenti di lavoro.</li><li>Non è un servizio di paghe o di consulenza del lavoro: l’esportazione delle presenze serve al tuo consulente.</li></ul></section>
<section><h2>Pagamento e disdetta</h2><p>Paghi con carta su pagina sicura Stripe. Disdetta e rimborsi: <a href="/legale/rimborsi/">Rimborsi e recesso</a>. Fattura intestata a ZDOS1.3.</p></section>
'''
page("/xcloud/prezzi/", "xCLOUD: prezzi", "xCLOUD by ZDOS: piani Starter, Pro e Business in accesso anticipato, prova di 14 giorni, stato del prodotto dichiarato.", xcloud, "/xcloud/prezzi/")

# ---------------- LEGALE ----------------
VER = "Versione 1.0 · 28 novembre 2026"
PRIVACY_VER = "Versione 1.1 · 5 dicembre 2026"
termini = f'''
<section class="hero doc"><h1>Termini di servizio</h1><p class="small">{VER}</p></section>
<div class="doc">
<h2>1. Chi siamo</h2><p>I servizi descritti su questo sito sono offerti da <b>ZDOS1.3</b>, P.IVA 11040550961 (di seguito «ZDOS1.3»). Contatto: <span data-contact>indirizzo email in arrivo</span>.</p>
<h2>2. Cosa vendiamo</h2><p>Servizi di gestione dei profili social, contenuti, grafiche e report (pagina <a href="/servizi/">Servizi</a>) e abbonamenti al software xCLOUD (pagina <a href="/xcloud/prezzi/">xCLOUD</a>). Ogni offerta riporta prezzo, contenuto e limiti. Le funzioni indicate come «in arrivo» non fanno parte di ciò che si acquista oggi.</p>
<h2>3. Ordini e pagamenti</h2><p>I pagamenti avvengono su pagine ospitate da Stripe. ZDOS1.3 non vede né conserva i dati della carta. I prezzi sono <b>IVA inclusa dove dovuta</b>; la fattura è disponibile su richiesta. La fattura è intestata a ZDOS1.3 e inviata ai dati fiscali forniti dal cliente.</p>
<h2>4. Abbonamenti</h2><p>Gli abbonamenti si rinnovano a ogni periodo (mese o anno) fino a disdetta. La disdetta si comunica prima della data di rinnovo e ha effetto dal periodo successivo. Il prezzo di accesso anticipato di xCLOUD vale per i primi 6 mesi; poi si applica il listino pieno con avviso scritto almeno 30 giorni prima.</p>
<h2>5. Servizi social: ruoli e limiti</h2><p>Lavoriamo sugli account del cliente, con accessi che il cliente può revocare. I contenuti sono approvati da una persona di ZDOS1.3 e dal cliente prima della pubblicazione. Non vendiamo né procuriamo follower, like, visualizzazioni o commenti falsi o acquistati, e non usiamo raccolta automatica di profili né messaggi non richiesti. Non garantiamo risultati: dipendono da settore, contenuti, budget e piattaforma. Il budget pubblicitario è pagato dal cliente alla piattaforma, dal suo account.</p>
<h2>6. Uso corretto</h2><p>Il cliente fornisce solo contenuti e accessi di cui ha diritto di disporre e rispetta le regole delle piattaforme. ZDOS1.3 può sospendere un servizio in caso di uso illecito o contrario ai regolamenti delle piattaforme.</p>
<h2>7. Informazioni su cripto-attività</h2><p>Le informazioni sui servizi legati a Solana e alle cripto-attività sono solo informative. Non costituiscono consulenza finanziaria o di investimento né promessa di rendimento. Questo sito non vende token.</p>
<h2>8. Responsabilità</h2><p>Per quanto consentito dalla legge, la responsabilità di ZDOS1.3 è limitata all’importo pagato per il servizio nel periodo in cui si è verificato il problema, salvo dolo o colpa grave. Restano ferme le tutele inderogabili dei consumatori.</p>
<h2>9. Legge e foro</h2><p>Si applica la legge italiana. Per i consumatori resta competente il foro del luogo di residenza o domicilio.</p>
<h2>10. Modifiche</h2><p>Eventuali modifiche ai termini sono pubblicate in questa pagina con la nuova data. Per gli abbonamenti attivi, le modifiche sfavorevoli sono comunicate con almeno 30 giorni di anticipo.</p>
</div>
'''
page("/legale/termini/", "Termini di servizio", "Termini di servizio di ZDOS1.3 per i servizi social e gli abbonamenti xCLOUD.", termini)
privacy = f'''
<section class="hero doc"><h1>Informativa sulla privacy</h1><p class="small">{PRIVACY_VER}</p></section>
<div class="doc">
<h2>Titolare del trattamento</h2><p><b>ZDOS1.3</b>, P.IVA 11040550961. Contatto per la privacy: <span data-contact>indirizzo email in arrivo</span>.</p>
<h2>Quali dati trattiamo e perché</h2>
<ul><li><b>Ordini e pagamenti.</b> Il pagamento avviene su Stripe, che tratta i dati di pagamento come titolare autonomo. A noi arrivano lo stato dell’ordine, l’identificativo del cliente Stripe e i dati necessari alla fatturazione (denominazione, indirizzo, partita IVA, email). Base giuridica: esecuzione del contratto e obblighi fiscali.</li>
<li><b>Servizi social.</b> Dati e accessi ai canali forniti dal cliente, usati solo per svolgere il servizio e cancellati o restituiti a fine incarico.</li>
<li><b>xCLOUD.</b> Oggi i dati inseriti restano nel browser del cliente e non vengono inviati a ZDOS1.3. Quando saranno disponibili account e sincronizzazione, questa informativa sarà aggiornata prima dell’attivazione.</li>
<li><b>Verifica del metodo di pagamento (merito).</b> Chi sceglie di verificare carta o IBAN lo fa su pagina Stripe, senza addebito. Conserviamo solo l’identificativo del cliente Stripe, lo stato «verificato», la data e l’indirizzo wallet collegato. Non conserviamo numeri di carta né IBAN.</li>
<li><b>Richieste di viaggio</b> (pagina <a href="/viaggi/">Viaggi</a>). Chi invia una richiesta di preventivo (lavoro o tempo libero) ci fornisce nome, email, eventuale telefono, itinerario, date, servizi richiesti e, per le trasferte aziendali, ragione sociale, partita IVA e dati di fatturazione (codice SDI, PEC, indirizzo, centro di costo). Li usiamo solo per rispondere e, quando un partner è attivo, inoltrare la richiesta. Conservazione: 12 mesi, poi cancellazione automatica. Puoi cancellare prima una richiesta con il codice ricevuto e la stessa email, dalla pagina Viaggi. Base giuridica: misure precontrattuali su tua richiesta e, per i dati aziendali, obblighi fiscali se nasce un incarico.</li>
<li><b>Dati tecnici.</b> Registri del server (indirizzo IP, data, pagina) per sicurezza e prevenzione degli abusi, conservati per un tempo limitato.</li></ul>
<h2>Cookie</h2><p>Usiamo solo strumenti tecnici necessari al funzionamento. Non usiamo cookie di profilazione su queste pagine.</p>
<h2>Destinatari</h2><p>Stripe (pagamenti), il fornitore del server, il nostro consulente fiscale per gli adempimenti e, per le richieste di viaggio, i partner abilitati a cui la richiesta viene inoltrata (quando un partner è attivo). Non vendiamo dati personali.</p>
<h2>Conservazione</h2><p>I dati fiscali per i tempi previsti dalla legge; le richieste di viaggio per 12 mesi (cancellazione automatica, o immediata su richiesta dalla pagina Viaggi); gli altri dati per il tempo necessario al servizio e poi cancellati.</p>
<h2>I tuoi diritti</h2><p>Puoi chiedere accesso, rettifica, cancellazione, limitazione, portabilità e opporti al trattamento scrivendo al contatto indicato sopra. Puoi anche presentare reclamo al Garante per la protezione dei dati personali.</p>
</div>
'''
page("/legale/privacy/", "Privacy", "Informativa sulla privacy di ZDOS1.3.", privacy)
rimborsi = f'''
<section class="hero doc"><h1>Rimborsi, recesso e disdetta</h1><p class="small">{VER}</p></section>
<div class="doc">
<h2>Abbonamenti (xCLOUD, gestione social mensile)</h2>
<ul><li><b>Disdetta.</b> Puoi disdire in qualsiasi momento; ha effetto dal rinnovo successivo e non si pagano periodi futuri. Scrivi al contatto del sito prima della data di rinnovo.</li>
<li><b>Prova gratuita xCLOUD di 14 giorni.</b> Se disdici entro i 14 giorni non paghi nulla. Dopo la prova si addebita il primo mese.</li>
<li><b>Mese già iniziato.</b> Non è previsto il rimborso della parte non usata, salvo errori nostri o malfunzionamenti non risolti.</li></ul>
<h2>Servizi una tantum (audit, pacchetto grafiche)</h2>
<ul><li>Rimborso totale se il servizio non è iniziato.</li><li>Se è iniziato, rimborso proporzionale al lavoro non ancora svolto, escluse le parti già consegnate.</li><li>Se la consegna è in ritardo rispetto ai tempi indicati e non concordi una nuova data, puoi chiedere il rimborso.</li></ul>
<h2>Consumatori: diritto di recesso</h2>
<p>Se acquisti come consumatore hai, in generale, 14 giorni per recedere da un contratto a distanza. Per i servizi che iniziano subito su tua richiesta, il rimborso è proporzionale a quanto già fornito. Per i contenuti digitali forniti subito, il recesso si perde solo se hai dato un consenso esplicito e preso atto di questa perdita. I servizi per le aziende (indicati «IVA esclusa») sono destinati a professionisti e imprese.</p>
<h2>Come chiedere un rimborso</h2><p>Scrivi a <span data-contact>indirizzo email in arrivo</span> indicando l’ordine. Rispondiamo entro 3 giorni lavorativi e, se dovuto, il rimborso torna sul metodo di pagamento originale entro 14 giorni.</p>
<h2>Verifica del metodo di pagamento (merito)</h2><p>Non comporta alcun addebito, quindi non c’è nulla da rimborsare.</p>
</div>
'''
page("/legale/rimborsi/", "Rimborsi, recesso e disdetta", "Politica di rimborso, recesso e disdetta di ZDOS1.3.", rimborsi)

# ---------------- RITORNO VERIFICA METODO (neutra) ----------------
ritorno = '''
<section class="hero doc"><h1>Verifica del metodo di pagamento</h1></section>
<div class="doc">
<p id="msg" class="notice" role="status">Controllo l’esito…</p>
<p class="small">Questa verifica <b>non ha addebitato nulla</b>. Segna soltanto l’idoneità del tuo profilo. Non conserviamo né numeri di carta né IBAN.</p>
<p><button class="btn" id="back" type="button" style="max-width:320px">Torna alla pagina precedente</button></p>
<p class="small"><a href="/merito/verifica/">Torna alla verifica del metodo di pagamento</a></p>
</div>
<script src="/pagamenti/assets/ritorno.js?v=2" defer></script>
'''
page("/verifica-metodo/", "Verifica del metodo di pagamento", "Esito della verifica del metodo di pagamento. Nessun addebito.", ritorno, noindex=True)

# ---------------- VERIFICA CARTA/IBAN (su x-zdos.it, nessun addebito) ----------------
verifica = """
<section class="hero doc"><h1>Verifica carta o IBAN</h1>
<p>Serve solo a segnare l’idoneità al merito. <b>Nessun addebito</b>, nemmeno simbolico: Stripe controlla che la carta o il conto esistano (per l’IBAN mostra il mandato SEPA da accettare). Non conserviamo numeri di carta né IBAN.</p>
</section>
<div class="card" id="vpay-box">
<p class="notice" id="vpay-msg" role="status">Controllo lo stato…</p>
<p><button class="btn" id="vpay-btn" type="button" disabled>Verifica carta/IBAN (nessun addebito)</button></p>
<div id="vpay-login" hidden>
  <div data-firma-box>
    <p>Per collegare la verifica al tuo wallet, accedi con una firma di accesso: non è una transazione e non muove fondi.</p>
    <p><button class="btn" type="button" data-zdos-firma>Accedi con il wallet</button></p>
    <div data-firma-wallets class="small"></div>
    <p class="small" data-firma-status role="status"></p>
  </div>
</div>
<p class="small">Salviamo solo l’identificativo cliente Stripe, lo stato «verificato», la data e il tuo wallet. La verifica non attiva pagamenti.</p>
</div>
"""
page("/merito/verifica/", "Verifica del metodo di pagamento", "Verifica carta o IBAN senza addebito, per l’idoneità al merito. Pagina di ZDOS1.3.", verifica, "/merito/verifica/", True,
     '<script src="/firma/firma.js?v=2" defer></script>\n<script src="/pagamenti/assets/verifica.js?v=2" defer></script>')
