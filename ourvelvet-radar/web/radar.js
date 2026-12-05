/* OurVelvet Radar anteprima. Nessun dato finto, nessun invio automatico. */
(function(){
  var BASE = window.OV_BASE || "";
  var API = window.OV_RADAR_API || (BASE ? BASE + "/api/radar" : "/radar-api");
  var TKEY = "ov_radar_token_v1";
  var IKEY = "ov_radar_id_v1";
  var AKEY = "ov_radar_admin_v1";
  var role = "", kind = "";
  var me = null, token = null, stageTimer = null;
  var $ = function(id){ return document.getElementById(id); };
  function msg(id, t, cls){ var e=$(id); if(!e)return; e.textContent=t||""; e.className="muted"+(cls?" "+cls:""); }
  function showMsg(t, cls){
    msg("r-msg", t, cls);
    var e=$("r-msg");
    if(e && t) try{ e.scrollIntoView({block:"nearest", behavior:"smooth"}); }catch(ex){}
  }
  function loadTok(){ try{ token=localStorage.getItem(TKEY)||""; }catch(e){ token=""; } }
  function saveTok(t){ token=t||""; try{ if(t)localStorage.setItem(TKEY,t); else localStorage.removeItem(TKEY);}catch(e){} }
  function loadId(){ try{ return localStorage.getItem(IKEY)||""; }catch(e){ return ""; } }
  function saveId(id){ try{ if(id) localStorage.setItem(IKEY,id); }catch(e){} }
  function adminKey(){ try{ return sessionStorage.getItem(AKEY)||$("a-key").value.trim(); }catch(e){ return $("a-key").value.trim(); } }
  function headers(json, admin){
    var h = { "Accept":"application/json" };
    if(json) h["Content-Type"]="application/json";
    if(token) h["X-Radar-Token"]=token;
    if(admin){ var k=adminKey(); if(k) h["X-Admin-Key"]=k; }
    return h;
  }
  async function api(path, opt){
    opt = opt||{};
    try{
      var r = await fetch(API+path, {
        method: opt.method||"GET",
        headers: headers(!!opt.body, opt.admin),
        body: opt.body? JSON.stringify(opt.body): undefined
      });
      var d=null; try{ d=await r.json(); }catch(e){ d={ok:false,error:"Risposta non valida"}; }
      if(!r.ok && !d.error) d.error="Errore "+r.status;
      return d;
    }catch(e){
      return {ok:false, error:"Rete non raggiungibile. Riprova."};
    }
  }
  function phantomProvider(){
    if(window.phantom && window.phantom.solana && window.phantom.solana.isPhantom) return window.phantom.solana;
    if(window.solana && window.solana.isPhantom) return window.solana;
    return null;
  }
  function b64sig(sig){
    if(!sig) return "";
    if(!(sig instanceof Uint8Array)){
      if(sig.signature) sig=sig.signature;
      else if(sig.data) sig=new Uint8Array(sig.data);
      else if(Array.isArray(sig)) sig=new Uint8Array(sig);
    }
    var s="", i;
    for(i=0;i<sig.length;i++) s+=String.fromCharCode(sig[i]);
    return btoa(s);
  }
  async function siws(){
    var prov=phantomProvider();
    if(!prov){
      return {ok:false, error:"Phantom non è disponibile in questo browser. Apri la pagina nell'app Phantom, oppure usa l'estensione. Non partono transazioni e non si muovono fondi."};
    }
    var n=await api("/auth/nonce");
    if(!n.ok) return n;
    try{
      var conn=await prov.connect();
      var addr=(conn && conn.publicKey)? String(conn.publicKey): (prov.publicKey? String(prov.publicKey): "");
      if(!addr) return {ok:false, error:"Connessione a Phantom annullata."};
      var message=String(n.template||"").split("{address}").join(addr);
      var signed=await prov.signMessage(new TextEncoder().encode(message), "utf8");
      return {ok:true, wallet:addr, message:message, signature:b64sig(signed), nonce:n.nonce};
    }catch(e){
      var m=(e && (e.message||e.code))? String(e.message||e.code): "Firma annullata.";
      if(/reject|denied|cancel|user/i.test(m)) m="Firma annullata.";
      return {ok:false, error:m};
    }
  }
  function setAuthView(mode){
    var created=mode==="created";
    if(!mode){
      if(me && me.id) mode="me";
      else if(loadId() || token) mode="login";
      else mode="create";
    }
    if(created) mode="create";
    if($("auth-create")) $("auth-create").classList.toggle("hidden", mode!=="create");
    if($("auth-in")) $("auth-in").classList.toggle("hidden", mode!=="login");
    if($("auth-me")) $("auth-me").classList.toggle("hidden", mode!=="me" && !created);
    if($("auth-title")) $("auth-title").textContent = created?"ID creato":(mode==="login"?"Accedi":(mode==="me"?"Il tuo ID":"Primo accesso"));
    if(mode==="login" && $("l-id") && !$("l-id").value && loadId()) $("l-id").value=loadId();
    if($("ch-out")) $("ch-out").classList.toggle("hidden", !(me && me.id));
    if($("me-nick") && me) $("me-nick").textContent=me.nick||"";
    if($("me-id") && me) $("me-id").textContent=me.id||"";
    if($("me-wallet")) $("me-wallet").textContent = (me && me.wallet)? ("Wallet collegato: "+me.wallet) : (me? "Nessun wallet collegato.": "");
    if($("me-ph")) $("me-ph").classList.toggle("hidden", !(me && me.id && !me.wallet));
  }
  function showTab(name){
    ["ruoli","reg","invito","palco","zona","share","staff"].forEach(function(n){
      var s=$("t-"+n); if(s)s.classList.toggle("hidden", n!==name);
    });
    document.querySelectorAll("#tabs button").forEach(function(b){ b.classList.toggle("on", b.getAttribute("data-t")===name); });
    if(name==="palco") loadStage();
    if(name==="invito"){ loadInvite(); loadBoard(); }
    if(name==="zona"){ loadNearby(); loadContacts(); }
    if(name==="share") loadShare();
    if(name==="ruoli") loadMistress();
    if(name==="reg") setAuthView(me && me.id ? "me" : (loadId()||token ? "login" : "create"));
  }
  document.getElementById("tabs").addEventListener("click", function(e){
    var b=e.target.closest("button"); if(b) showTab(b.getAttribute("data-t"));
  });

  function pickRole(r, k){
    role=r; if(r!=="slave") kind=""; else if(k) kind=k;
    $("pick-m").classList.toggle("sel", r==="mistress");
    $("pick-s").classList.toggle("sel", r==="slave");
    $("slave-kind").classList.toggle("hidden", r!=="slave");
    $("r-role").value=r;
    if(r==="slave") $("r-kind-w").classList.remove("hidden"); else $("r-kind-w").classList.add("hidden");
    if(k) $("r-kind").value=k;
    showTab("reg");
  }
  $("pick-m").addEventListener("click", function(){ pickRole("mistress"); });
  $("pick-s").addEventListener("click", function(){ pickRole("slave"); });
  $("slave-kind").addEventListener("click", function(e){
    var b=e.target.closest("[data-k]"); if(!b)return; pickRole("slave", b.getAttribute("data-k"));
  });
  $("r-role").addEventListener("change", function(){
    role=this.value;
    $("r-kind-w").classList.toggle("hidden", role!=="slave");
  });

  async function loadMistress(){
    var d=await api("/mistresses");
    var box=$("ms-list"); if(!d.ok){ box.textContent=d.error||"Non disponibile."; return; }
    var html="";
    (d.official||[]).forEach(function(m){
      html+='<div class="cardp"><div class="flex justify-between gap-2 flex-wrap"><b class="text-pink-50">'+esc(m.nick)+'</b><span class="ai-tag">AI</span></div><p class="muted mt-1">'+esc(m.label)+' · '+esc(m.blurb)+'</p>'+(m.handle_x?'<p class="mt-1"><a class="underline" href="'+esc(m.url||("#"))+'" target="_blank" rel="noopener">'+esc(m.handle_x)+'</a></p>':'')+'</div>';
    });
    if((d.verified||[]).length){
      d.verified.forEach(function(m){
        html+='<div class="cardp"><b class="text-pink-50">'+esc(m.nick)+'</b> <span class="chip on">verificata</span><p class="muted mt-1">Mistress umana. Handle pubblici: '+[m.handle_x,m.handle_dc,m.handle_tg].filter(Boolean).map(esc).join(" · ")+'</p></div>';
      });
    } else {
      html+='<p class="muted">Nessuna Mistress umana verificata al momento.</p>';
    }
    box.innerHTML=html;
  }

  function esc(s){ return String(s||"").replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c];}); }

  function applyMe(u, extra){
    me=u||null;
    if(u&&u.id){
      $("ch-id").textContent="ID: "+u.id;
      $("inv-me").classList.remove("hidden");
      $("inv-need").classList.add("hidden");
      $("inv-id").textContent=u.id;
      var link=(location.origin+BASE+"/radar/?ref="+encodeURIComponent(u.id)+"&utm_source=invite&utm_medium=share&utm_campaign=radar");
      if(extra&&extra.invite_link) link=extra.invite_link;
      $("inv-link").value=link;
      var txt="Entra nel Radar OurVelvet con il mio invito "+u.id+". Solo 18+, consenso, safeword ROSSO. VELVET è un gettone di comunità.";
      $("inv-x").href="https://x.com/intent/tweet?text="+encodeURIComponent(txt)+"&url="+encodeURIComponent(link);
    } else {
      $("ch-id").textContent="ID: OV-····-VELVET";
      $("inv-me").classList.add("hidden");
      $("inv-need").classList.remove("hidden");
    }
    if($("ch-out")) $("ch-out").classList.toggle("hidden", !(u && u.id));
    if($("me-nick")) $("me-nick").textContent=u&&u.nick?u.nick:"";
    if($("me-id")) $("me-id").textContent=u&&u.id?u.id:"";
    if($("me-wallet")) $("me-wallet").textContent = (u && u.wallet)? ("Wallet collegato: "+u.wallet) : (u? "Nessun wallet collegato.": "");
    if($("me-ph")) $("me-ph").classList.toggle("hidden", !(u && u.id && !u.wallet));
  }

  async function refreshMe(){
    if(!token){ applyMe(null); return; }
    var d=await api("/me");
    if(!d.ok){ saveTok(""); applyMe(null); return; }
    applyMe(d.user);
    $("inv-count").textContent=(d.invited||[]).length;
    $("inv-people").textContent=(d.invited||[]).length? ("Pseudonimi: "+d.invited.join(", ")) : "Ancora nessuno.";
    if(d.signal&&d.signal.active){
      $("z-st").innerHTML='Segnale acceso'+(d.signal.city?(" · "+esc(d.signal.city)):"")+' · scade <span data-ex="'+d.signal.expires+'"></span>';
    } else $("z-st").textContent="Segnale spento.";
    if($("reg-done") && !$("reg-done").classList.contains("hidden") && me) setAuthView("created");
  }

  async function doRegister(withPhantom){
    showMsg("Invio…");
    var body={
      nick:$("r-nick").value.trim(),
      role:$("r-role").value,
      slave_kind:$("r-kind").value,
      handle_x:$("r-x").value.trim(),
      handle_dc:$("r-dc").value.trim(),
      handle_tg:$("r-tg").value.trim(),
      email:$("r-em").value.trim(),
      invite:$("r-inv").value.trim(),
      age18:$("r-18").checked,
      consent:$("r-co").checked,
      safeword:$("r-sw").checked
    };
    if(withPhantom){
      showMsg("Apro Phantom per la firma. Nessuna transazione, nessun fondo.");
      var sig=await siws();
      if(!sig.ok){ showMsg(sig.error,"err"); return; }
      body.wallet=sig.wallet; body.message=sig.message; body.signature=sig.signature; body.nonce=sig.nonce;
    }
    var d=await api("/register",{method:"POST",body:body});
    if(!d.ok){ showMsg(d.error,"err"); return; }
    saveTok(d.token);
    if(d.user && d.user.id) saveId(d.user.id);
    applyMe(d.user,d);
    $("reg-box").classList.add("hidden");
    $("reg-done").classList.remove("hidden");
    $("d-id").textContent=d.user.id;
    $("d-code").textContent=d.verify_code;
    $("d-rec").textContent=d.recovery;
    var how="Pubblica il codice "+d.verify_code+" sulla bio o in un post del tuo handle, da te. Noi non postiamo niente.";
    if(d.verify_channel==="x") how+=" Su X puoi usare il pulsante qui sotto.";
    else if(d.verify_channel==="telegram") how+=" Su Telegram puoi scriverlo in un messaggio a @OurVelvetHub.";
    else how+=" Pubblicalo in un post visibile o invialo in privato allo staff.";
    $("d-how").textContent=how+" "+(d.note||"");
    var tweet="Verifica OurVelvet "+d.verify_code+" · solo 18+ · safeword ROSSO";
    $("d-x").href="https://x.com/intent/tweet?text="+encodeURIComponent(tweet);
    setAuthView("created");
    showMsg("ID creato. Conserva il codice di recupero.","ok");
    refreshMe();
  }
  $("r-go").addEventListener("click", function(){ doRegister(false); });
  $("r-ph").addEventListener("click", function(){ doRegister(true); });
  $("d-copy").addEventListener("click", function(){
    var t="Verifica OurVelvet "+$("d-code").textContent+" · solo 18+ · safeword ROSSO";
    navigator.clipboard.writeText(t).then(function(){ msg("r-msg","Testo copiato.","ok"); });
  });
  $("d-check").addEventListener("click", async function(){
    var d=await api("/verify/check",{method:"POST",body:{post_url:$("d-url").value.trim()}});
    if(d.verify_code) $("d-code").textContent=d.verify_code;
    msg("r-msg", d.note||d.error||"", d.ok?"ok":"err");
  });
  $("l-go").addEventListener("click", async function(){
    showMsg("Accesso…");
    var d=await api("/login",{method:"POST",body:{id:$("l-id").value, recovery:$("l-rec").value}});
    if(!d.ok){ showMsg(d.error,"err"); return; }
    saveTok(d.token); if(d.user&&d.user.id) saveId(d.user.id);
    applyMe(d.user); setAuthView("me"); await refreshMe();
    showMsg("Bentornato, "+d.user.nick+".","ok");
  });
  $("l-ph").addEventListener("click", async function(){
    showMsg("Apro Phantom per la firma. Nessuna transazione, nessun fondo.");
    var sig=await siws();
    if(!sig.ok){ showMsg(sig.error,"err"); return; }
    var d=await api("/login/phantom",{method:"POST",body:{wallet:sig.wallet,message:sig.message,signature:sig.signature,nonce:sig.nonce}});
    if(!d.ok){ showMsg(d.error,"err"); return; }
    saveTok(d.token); if(d.user&&d.user.id) saveId(d.user.id);
    applyMe(d.user); setAuthView("me"); await refreshMe();
    showMsg("Bentornato, "+d.user.nick+".","ok");
  });
  async function doLogout(){
    if(token) await api("/logout",{method:"POST",body:{}});
    saveTok("");
    me=null;
    applyMe(null);
    setAuthView(loadId()?"login":"create");
    showMsg("Sei uscito. Per rientrare usa l'ID e il codice di recupero, oppure Phantom se l'hai collegato.","ok");
  }
  async function linkWallet(){
    showMsg("Apro Phantom per la firma. Nessuna transazione, nessun fondo.");
    var sig=await siws();
    if(!sig.ok){ showMsg(sig.error,"err"); return; }
    var d=await api("/wallet/link",{method:"POST",body:{wallet:sig.wallet,message:sig.message,signature:sig.signature,nonce:sig.nonce}});
    if(!d.ok){ showMsg(d.error,"err"); return; }
    applyMe(d.user); await refreshMe();
    if($("reg-done") && !$("reg-done").classList.contains("hidden")) setAuthView("created");
    showMsg("Wallet collegato.","ok");
  }
  if($("l-new")) $("l-new").addEventListener("click", function(){ setAuthView("create"); showMsg(""); });
  if($("l-have")) $("l-have").addEventListener("click", function(){ setAuthView("login"); showMsg(""); });
  if($("me-ph")) $("me-ph").addEventListener("click", function(){ linkWallet(); });
  if($("me-out")) $("me-out").addEventListener("click", function(){ doLogout(); });
  if($("ch-out")) $("ch-out").addEventListener("click", function(){ doLogout(); });

  async function loadInvite(){ await refreshMe(); }
  $("inv-copy").addEventListener("click", function(){
    navigator.clipboard.writeText($("inv-link").value).then(function(){ msg("inv-msg","Link copiato.","ok"); });
  });
  $("inv-val").addEventListener("click", async function(){
    var c=$("inv-check").value.trim(); if(!c) return;
    var d=await api("/invite/"+encodeURIComponent(c));
    if(!d.ok){ msg("inv-msg",d.error,"err"); return; }
    msg("inv-msg", d.valid? ("Codice valido, è di "+d.nick+(d.verified?" (verificato)":" (in verifica)")+".") : "Questo codice non risulta nel Radar.", d.valid?"ok":"warn");
  });
  async function loadBoard(){
    var d=await api("/leaderboard");
    if(!d.ok||!d.rows||!d.rows.length){ $("lb").textContent="Nessun invito registrato ancora."; return; }
    $("lb").innerHTML="<ol class='list'>"+d.rows.map(function(r,i){return "<li class='cardp'>"+(i+1)+". <b>"+esc(r.nick)+"</b> · "+r.invites+" inviti</li>";}).join("")+"</ol>";
  }

  function fmtLeft(ts){
    var s=ts-Math.floor(Date.now()/1000); if(s<=0) return "00:00:00";
    var h=Math.floor(s/3600), m=Math.floor((s%3600)/60), sec=s%60;
    return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+":"+String(sec).padStart(2,"0");
  }
  async function loadStage(){
    var d=await api("/stage"); if(!d.ok) return;
    var label={closed:"Palco: chiuso",scheduled:"Palco: in apertura",open:"Palco: aperto"}[d.status]||"Palco: —";
    $("ch-palco").textContent=label;
    $("ch-palco").className="chip "+(d.status==="open"?"on":d.status==="scheduled"?"warn":"off");
    $("p-st").textContent=label.toUpperCase();
    $("p-title").textContent=d.title|| (d.status==="closed"?"Palco chiuso":"Palco OurVelvet");
    $("p-note").textContent=d.note||"";
    $("p-dc").href=(d.discord_url&&/^https:\/\/x\.com\//.test(d.discord_url))?d.discord_url:"https://x.com/ZDOS_Core";
    $("p-tg").href=d.telegram_url||"https://t.me/OurVelvetHub";
    $("p-join").disabled = d.status==="closed";
    $("p-join").textContent = d.joined? "Sei iscritto" : "Iscrivimi";
    $("p-list").textContent = (d.attendees&&d.attendees.length)? d.attendees.join(" · ") : "Nessun iscritto.";
    if(stageTimer) clearInterval(stageTimer);
    function tick(){
      if(d.status==="scheduled"&&d.starts_at) $("p-cd").textContent=fmtLeft(d.starts_at);
      else if(d.status==="open"&&d.ends_at) $("p-cd").textContent="Chiude tra "+fmtLeft(d.ends_at);
      else $("p-cd").textContent=d.status==="open"?"LIVE":"—";
    }
    tick(); if(d.status!=="closed") stageTimer=setInterval(tick,1000);
  }
  $("p-join").addEventListener("click", async function(){
    var d=await api("/stage/rsvp",{method:"POST",body:{}});
    if(!d.ok){ $("p-note").textContent=d.error; return; }
    await loadStage();
  });

  function coarsen(lat,lon){
    var g=0.05;
    return [Math.round(Math.round(lat/g)*g*100)/100, Math.round(Math.round(lon/g)*g*100)/100];
  }
  async function pulse(extra){
    var body={ city:$("z-city").value.trim(), duration:parseInt($("z-dur").value,10) };
    if(extra){ body.lat=extra[0]; body.lon=extra[1]; }
    var d=await api("/pulse",{method:"POST",body:body});
    msg("z-msg", d.ok? "Segnale acceso. Scade da solo.": d.error, d.ok?"ok":"err");
    if(d.ok){ await refreshMe(); await loadNearby(); }
  }
  $("z-on").addEventListener("click", function(){ pulse(); });
  $("z-geo").addEventListener("click", function(){
    if(!navigator.geolocation){ msg("z-msg","Geolocalizzazione non disponibile su questo dispositivo.","err"); return; }
    msg("z-msg","Chiedo la zona al browser: le coordinate verranno arrotondate prima di partire.");
    navigator.geolocation.getCurrentPosition(function(pos){
      pulse(coarsen(pos.coords.latitude, pos.coords.longitude));
    }, function(){ msg("z-msg","Permesso negato. Puoi scrivere comunque una città.","warn"); }, { enableHighAccuracy:false, timeout:8000, maximumAge:60000 });
  });
  $("z-off").addEventListener("click", async function(){
    var d=await api("/off",{method:"POST",body:{}});
    msg("z-msg", d.ok? "Segnale spento.": d.error, d.ok?"ok":"err");
    await refreshMe(); await loadNearby();
  });
  async function loadNearby(){
    if(!token){ $("z-list").textContent="Registrati e accendi il segnale per vedere la zona."; return; }
    var d=await api("/nearby");
    if(!d.ok){ $("z-list").textContent=d.error; return; }
    if(!d.active){ $("z-list").textContent="Segnale spento."; return; }
    if(!d.people||!d.people.length){ $("z-list").textContent="Nessun altro segnale nella tua zona, per ora."; return; }
    $("z-list").innerHTML=d.people.map(function(p){
      var role=p.role==="mistress"?"Mistress":("Slave"+(p.slave_kind?(" · "+p.slave_kind):""));
      return '<div class="cardp flex justify-between gap-2 items-center flex-wrap"><div><b>'+esc(p.nick)+'</b> <span class="muted">'+esc(role)+' · '+esc(p.zone)+(p.city?(" · "+esc(p.city)):"")+'</span></div><button class="btns" type="button" data-ask="'+esc(p.id)+'">Chiedi contatto</button></div>';
    }).join("");
  }
  $("z-list").addEventListener("click", async function(e){
    var b=e.target.closest("[data-ask]"); if(!b)return;
    var d=await api("/contact/request",{method:"POST",body:{to:b.getAttribute("data-ask")}});
    msg("z-msg", d.ok? "Richiesta inviata. Resta in attesa dell'accettazione.": d.error, d.ok?"ok":"err");
    loadContacts();
  });
  async function loadContacts(){
    if(!token){ $("z-ct").textContent="Nessuna richiesta."; return; }
    var d=await api("/contacts");
    if(!d.ok||!d.items||!d.items.length){ $("z-ct").textContent="Nessuna richiesta."; return; }
    $("z-ct").innerHTML=d.items.map(function(it){
      var h="";
      if(it.status==="accepted"&&it.handles){
        h="<p class='muted mt-1'>Handle (solo dopo l'accordo): "+[it.handles.x,it.handles.discord,it.handles.telegram].filter(Boolean).map(esc).join(" · ")+"</p>";
      }
      var act="";
      if(it.status==="pending"&&!it.from_me){
        act='<button class="btns" data-cid="'+it.id+'" data-a="accept">Accetta</button> <button class="btns" data-cid="'+it.id+'" data-a="decline">Rifiuta</button>';
      }
      var st=it.status==="pending"?(it.from_me?"in attesa":"da accettare"):it.status;
      return '<div class="cardp"><b>'+esc(it.nick)+'</b> · '+esc(st)+' '+act+h+'</div>';
    }).join("");
  }
  $("z-ct").addEventListener("click", async function(e){
    var b=e.target.closest("[data-cid]"); if(!b)return;
    await api("/contact/respond",{method:"POST",body:{id:parseInt(b.getAttribute("data-cid"),10), action:b.getAttribute("data-a")}});
    loadContacts();
  });

  function loadShare(){
    if(!me||!me.id){ $("sh-need").classList.remove("hidden"); $("sh-ok").classList.add("hidden"); return; }
    $("sh-need").classList.add("hidden"); $("sh-ok").classList.remove("hidden");
    var img=API+"/card/"+me.id+".png";
    $("sh-img").src=img;
    $("sh-dl").href=img; $("sh-dl").setAttribute("download", me.id+".png");
    var link=$("inv-link").value;
    $("sh-x").href="https://x.com/intent/tweet?text="+encodeURIComponent("Il mio invito OurVelvet "+me.id+". Solo 18+, consenso, safeword ROSSO.")+"&url="+encodeURIComponent(link);
  }
  $("sh-gen").addEventListener("click", function(){
    if(!me) return;
    var link=$("inv-link").value;
    var ch=$("sh-ch").value;
    var common="Solo adulti, solo consenso, safeword ROSSO. VELVET è un gettone di comunità, nessun rendimento.";
    var t="";
    if(ch==="X") t="Radar OurVelvet · palco e inviti\n\nIl mio codice: "+me.id+"\n"+link+"\n\n"+common+"\n#OurVelvet #VelvetCity";
    else if(ch==="Discord") t="**Radar della Carne**\nCodice invito `"+me.id+"`\n"+link+"\n\n"+common+"\nSala: https://x.com/ZDOS_Core";
    else t="Radar della Carne — OurVelvet\nCodice invito: "+me.id+"\n"+link+"\n\n"+common+"\nCanale: https://t.me/OurVelvetHub";
    $("sh-tx").value=t;
  });
  $("sh-cp").addEventListener("click", function(){
    if(!$("sh-tx").value) $("sh-gen").click();
    navigator.clipboard.writeText($("sh-tx").value).then(function(){ $("sh-tx").classList.add("ok"); });
  });

  function toUnix(v){ if(!v) return null; var t=Date.parse(v); return isNaN(t)?null:Math.floor(t/1000); }
  document.querySelector("#t-staff").addEventListener("click", function(e){
    var b=e.target.closest("[data-st]"); if(!b)return;
    (async function(){
      try{ sessionStorage.setItem(AKEY, $("a-key").value.trim()); }catch(ex){}
      var body={ action:b.getAttribute("data-st"), title:$("a-title").value, note:$("a-note").value, starts_at:toUnix($("a-start").value), ends_at:toUnix($("a-end").value) };
      var d=await api("/admin/stage",{method:"POST",body:body,admin:true});
      msg("a-msg", d.ok? "Palco aggiornato.": d.error, d.ok?"ok":"err");
      if(d.ok) loadStage();
    })();
  });
  $("a-pend").addEventListener("click", async function(){
    try{ sessionStorage.setItem(AKEY, $("a-key").value.trim()); }catch(e){}
    var d=await api("/admin/pending",{admin:true});
    if(!d.ok){ msg("a-msg",d.error,"err"); return; }
    if(!d.pending.length){ $("a-list").innerHTML="<p class='muted'>Nessuno in attesa.</p>"; return; }
    $("a-list").innerHTML=d.pending.map(function(u){ return '<div class="cardp">'+esc(u.nick)+' · '+esc(u.id)+' · '+esc(u.role)+' · '+(u.handle_x||u.handle_tg||u.handle_dc||"")+'</div>'; }).join("");
  });
  $("a-ver").addEventListener("click", async function(){
    try{ sessionStorage.setItem(AKEY, $("a-key").value.trim()); }catch(e){}
    var d=await api("/admin/verify",{method:"POST",body:{id:$("a-id").value,action:"verify"},admin:true});
    msg("a-msg", d.ok? "Profilo verificato.": d.error, d.ok?"ok":"err");
  });
  $("a-del").addEventListener("click", async function(){
    if(!confirm("Cancellare questo profilo e i suoi dati dal Radar?")) return;
    try{ sessionStorage.setItem(AKEY, $("a-key").value.trim()); }catch(e){}
    var d=await api("/admin/delete",{method:"POST",body:{id:$("a-id").value},admin:true});
    msg("a-msg", d.ok? "Profilo cancellato.": d.error, d.ok?"ok":"err");
  });

  // ?ref=
  var q=new URLSearchParams(location.search);
  var ref=q.get("ref")||q.get("invite")||"";
  if(ref){ $("r-inv").value=ref.toUpperCase(); }

  loadTok();
  refreshMe().then(function(){ loadMistress(); loadStage(); loadBoard(); });
  showTab("ruoli");
})();
