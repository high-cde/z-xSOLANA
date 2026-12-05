/* OurVelvet shell v1 — ZDOS1.3. Menu unico, age gate 18+ su ogni pagina, footer legale. Nessun tracciamento. */
(function(){
  var DC="https://x.com/ZDOS_Core";
  var MENU=[
    ["Home",[["✨ Home OurVelvet","/","La stanza rossa"]]],
    ["Crea",[["🎨 Studio 18+","/#ourvelvet-generator","Foto-manifesto e fumetti; i video li caricano i creator"],["🏆 Contest Carne e Lattice","/#contest-18",""]]],
    ["Gioca",[["🕯️ Lobby Velvet Club","/lobby/","Ingresso con ID e ruolo"],["📡 Il Radar della Carne","/radar/","Ruoli, inviti, palco. Nessun incontro reale"]]],
    ["Guarda & Compra",[["📼 Videoteca","/#real-videoteca",""],["🛍️ Smartshop & Lingerie","/#ecommerce-shop","Negozi 18+ reali"],["📸 Shop Foto & Video (SOL/$OV)","/shop.html",""],["🤖 AI Directory & Recensioni","/ai-directory/preview/","Schede e voti degli utenti"]]],
    ["Community",[["⭐ Velvet Star","/ai-directory/preview/stars.html","Iscrizione creator, verifica, classifica"],["💎 Creator & Fan Hub","/#creator-fan-hub",""],["🛡️ Safe Chat","/#safe-public-chat",""],["📰 Notizie al Femminile","/#women-news-feed",""],["𝕏 @ZDOS_Core",DC,""],["✈️ Telegram @OurVelvetHub","https://t.me/OurVelvetHub",""],["𝕏 Rubina @Rubinvonblut","https://x.com/Rubinvonblut",""]]],
    ["Identità",[["👑 Super Badge","/badge","ID, ruolo, livello, verifica"],["🔑 Invito & ID OurVelvet","/invite-gate.html",""],["🃏 Lodge Card","/lodge-card.html",""]]],
    ["ZDOS",[["🖥️ ZDOS · ISO ufficiale","/#zdos-sezione",""],["🧬 Zlang by ZDOS","/#zlang-by-zdos","Collaborazioni"],["🔁 ZSwap (VELVET)","https://swap.x-zdos.it/",""],["🎯 ZQuest","https://quest.x-zdos.it/",""]]],
    ["Info",[["⚖️ Termini","/legal/#termini",""],["🔒 Privacy","/legal/#privacy",""],["©️ DMCA / rimozione","/legal/#dmca",""],["📋 Dichiarazione 18 U.S.C. 2257","/legal/#c2257",""],["✉️ Contatti","/legal/#contatti",""],["🗺️ Mappa del sito","/map/",""]]],
    ["Staff",[["🛰️ Nexus Console","/dashboard.html","Area staff"],["🎛️ Command Deck","/command-deck/","Area staff"]]]
  ];
  var BASE=(window.OV_BASE||"");
  function u(h){return (/^https?:/.test(h)||/^\/(hub|assets|api|ai-directory\/preview)\//.test(h))?h:BASE+h;}
  function ext(h){return /^https?:/.test(h);}
  function el(t,a,h){var e=document.createElement(t);for(var k in a)e.setAttribute(k,a[k]);if(h!=null)e.innerHTML=h;return e;}
  var here=location.pathname.replace(BASE,"")||"/";
  function linkHTML(it){var h=u(it[1]);var cur=(it[1]===here)?" cur":"";return '<a class="ovs-link'+cur+'" href="'+h+'"'+(ext(it[1])?' target="_blank" rel="noopener"':'')+'>'+it[0]+(it[2]?'<small>'+it[2]+'</small>':'')+'</a>';}
  function buildDrawer(){
    var d=el("div",{"class":"ovs-drawer",id:"ovs-drawer",role:"dialog","aria-label":"Menu OurVelvet"});
    var html='<div class="ovs-panel"><div style="display:flex;justify-content:space-between;align-items:center"><span class="ovs-brand">OV<b>♥</b> MENU</span><button class="ovs-btn" type="button" data-ovs-close>✕ Chiudi</button></div>';
    MENU.forEach(function(g){html+='<div class="ovs-group">'+g[0]+'</div>';g[1].forEach(function(it){html+=linkHTML(it);});});
    html+='<p style="font-size:10px;opacity:.7;text-align:center;margin-top:14px">Solo 18+ · consenso · safeword ROSSO</p></div>';
    d.innerHTML=html;
    d.addEventListener("click",function(e){if(e.target===d||e.target.hasAttribute("data-ovs-close"))d.classList.remove("open");});
    document.addEventListener("keydown",function(e){if(e.key==="Escape")d.classList.remove("open");});
    document.body.appendChild(d);return d;
  }
  function injectHomeGroups(menu){
    // Home: le voci della home restano; aggiungo solo i gruppi che mancano (stesse voci del menu unico).
    var box=menu.querySelector(".max-w-6xl")||menu;
    var wrap=el("div",{"class":"grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4","data-ovs":"extra"});
    [["Club & Identità",[MENU[2][1][0],MENU[5][1][0],MENU[5][1][1],MENU[5][1][2],MENU[4][1][0]]],["Directory & Social",[MENU[3][1][3],MENU[3][1][2],MENU[4][1][4],MENU[4][1][6]]],["ZDOS",MENU[6][1]],["Info",MENU[7][1]]].forEach(function(g){
      var c=el("div",{"class":"space-y-2"});c.innerHTML='<p class="menu-group-title text-[10px] text-pink-400 uppercase border-b border-pink-500/30 pb-1">'+g[0]+'</p>'+g[1].map(function(it){return linkHTML(it).replace('class="ovs-link','class="menu-link block p-3 rounded bg-pink-950/30 border border-pink-500/20 hover:bg-pink-900/50 text-pink-200 transition ovs-l');}).join("");
      wrap.appendChild(c);
    });
    var foot=box.querySelector('[data-i18n="m_foot"]');box.insertBefore(wrap,foot||null);
  }
  function gate(){
    var ok=false;try{ok=localStorage.getItem("ov_age18_v1")==="1";}catch(e){}
    if(ok)return;
    document.body.classList.add("ovs-locked");
    var g=el("div",{"class":"ovs-gate",id:"ovs-gate",role:"dialog","aria-modal":"true","aria-label":"Verifica età 18+"});
    g.innerHTML='<div class="box"><h2>OV♥ Solo adulti</h2><p>Questo sito contiene materiale per adulti caricato da creator maggiorenni. Entrando dichiari che:</p><ul><li>hai almeno <b>18 anni</b> (o la maggiore età del tuo paese, se più alta);</li><li>accedi per tua scelta e nel tuo paese è legale;</li><li>rispetti consenso esplicito e la safeword <b style="color:#ff1f5b">ROSSO</b>;</li><li>sai che qui sono <b>vietati minori e personaggi dall\'aspetto minorile</b>, anche disegnati o generati.</li></ul><label><input type="checkbox" id="ovs-c1"> Ho 18 anni o più e accetto i <a href="'+u("/legal/#termini")+'" style="color:#ff9fb8">Termini</a> e la <a href="'+u("/legal/#privacy")+'" style="color:#ff9fb8">Privacy</a>.</label><div class="row"><button class="ovs-enter" id="ovs-in" disabled>Entra</button><a class="ovs-exit" href="https://www.google.com/">Esci</a></div><p style="font-size:10px;opacity:.65;margin-top:12px;text-align:center">ZDOS1.3 · P.IVA 11040550961 · la scelta resta salvata solo su questo dispositivo.</p></div>';
    document.body.appendChild(g);
    var c=g.querySelector("#ovs-c1"),b=g.querySelector("#ovs-in");
    c.addEventListener("change",function(){b.disabled=!c.checked;});
    b.addEventListener("click",function(){try{localStorage.setItem("ov_age18_v1","1");sessionStorage.setItem("vh_18","1");}catch(e){}g.remove();document.body.classList.remove("ovs-locked");});
  }
  function footer(){
    if(document.querySelector(".ovs-foot"))return;
    var host=document.getElementById("vh-footer");
    var f=el(host?"div":"footer",{"class":"ovs-foot"});
    f.innerHTML='<div>Solo 18+ · consenso esplicito · safeword <b style="color:#ff1f5b">ROSSO</b> · vietati minori e personaggi dall\'aspetto minorile</div><div style="margin:8px 0"><a href="'+u("/legal/#termini")+'">Termini</a><a href="'+u("/legal/#privacy")+'">Privacy</a><a href="'+u("/legal/#dmca")+'">DMCA</a><a href="'+u("/legal/#c2257")+'">2257</a><a href="'+u("/legal/#contatti")+'">Contatti</a><a href="'+u("/map/")+'">Mappa</a></div><div>© ZDOS1.3 · P.IVA 11040550961 · Licenza proprietaria ZSEL · VELVET ($OV) è un gettone di comunità: nessun rendimento promesso.</div>';
    if(host){f.style.marginTop="12px";f.style.border="0";f.style.background="transparent";host.appendChild(f);}else document.body.appendChild(f);
  }
  function init(){
    gate();
    try{var cs=getComputedStyle(document.body);if(cs.display.indexOf("flex")>=0&&cs.flexDirection.indexOf("row")===0){document.body.style.flexWrap="wrap";document.body.style.alignContent="flex-start";}}catch(e){}
    var home=document.getElementById("dropdown-menu");
    if(home){injectHomeGroups(home);}
    else{
      var bar=el("div",{"class":"ovs-bar"});
      bar.innerHTML='<a class="ovs-brand" href="'+u("/")+'">OURVELVET <b>♥</b> ROSE</a><span style="display:flex;gap:6px"><a class="ovs-btn" href="'+u("/lobby/")+'">🕯️ Lobby</a><button class="ovs-btn" type="button" id="ovs-open">☰ Menu</button></span>';
      document.body.insertBefore(bar,document.body.firstChild);
      var d=buildDrawer();bar.querySelector("#ovs-open").addEventListener("click",function(){d.classList.add("open");});
    }
    footer();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
  window.OV_MENU=MENU;
})();
