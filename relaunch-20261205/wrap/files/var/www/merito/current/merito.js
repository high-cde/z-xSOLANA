/* Miner merito VELVET · OurVelvet. Solo letture da /merito/api e /zcomm/api. © 2026 ZDOS1.3 */
(function(){
  "use strict";
  var $=function(id){return document.getElementById(id)};
  var esc=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
  var nf=function(n,d){if(n==null||isNaN(n))return "—";return Number(n).toLocaleString("it-IT",{maximumFractionDigits:d==null?0:d})};
  var COL={mistress:"#b56cff",fedele:"#ff4d6d",curioso:"#e6c06a",slave:"#69f0ae"};
  var LAB={mistress:"Mistress/Master",fedele:"Slave · Fedele",curioso:"Slave · Curioso",slave:"Slave"};
  var EVL={profile_created:"nuovo ID Radar",role_set:"ruolo",invite_accepted:"invito accolto",profile_verified:"profilo verificato",invitee_verified:"invitato verificato",profile_revoked:"ID revocato",stage_rsvp:"RSVP stanza",work_certified:"opera certificata",quest_done:"quest fatta",discord_linked:"ruolo collegato",discord_unlinked:"ruolo tolto",payout_sent:"premio inviato",payout_held:"premio in attesa",badge_verified:"badge verificato"};
  var STL={sent:["inviato","on"],held:["in attesa","wait"],planned:["previsto","wait"],dry_run_ok:["dry-run ok","wait"],dry_run_failed:["non inviato","no"],to_verify:["da verificare","no"],empty:["nessun punto","wait"],stopped:["fermo","no"],partial:["parziale","wait"]};
  function get(u,h){return fetch(u,{headers:h||{},cache:"no-store"}).then(function(r){return r.json().then(function(j){if(!r.ok)throw j;return j})})}

  function chart(s){
    var c=$("chart"),ctx=c.getContext("2d"),W=c.width,H=c.height,L=44,B=34,T=12,R=8;
    ctx.clearRect(0,0,W,H);
    var days=s.days,roles=s.roles,max=0,tot=0;
    days.forEach(function(_,i){var v=0;roles.forEach(function(r){v+=s.points[r][i]});max=Math.max(max,v);tot+=v});
    $("chart-empty").hidden=tot>0;
    var top=Math.max(5,Math.ceil(max/5)*5),bw=(W-L-R)/days.length;
    ctx.font="12px 'JetBrains Mono',monospace";ctx.fillStyle="#f9a8d4";ctx.strokeStyle="#ff1f5b26";ctx.lineWidth=1;
    for(var g=0;g<=5;g++){var y=T+(H-T-B)*(1-g/5);ctx.beginPath();ctx.moveTo(L,y);ctx.lineTo(W-R,y);ctx.stroke();ctx.fillText(String(Math.round(top*g/5)),4,y+4)}
    days.forEach(function(d,i){
      var x=L+i*bw+bw*0.15,acc=0;
      roles.forEach(function(r){var v=s.points[r][i];if(!v)return;var h=(H-T-B)*v/top;ctx.fillStyle=COL[r];ctx.fillRect(x,H-B-acc-h,bw*0.7,h);acc+=h});
      if(i%5===4||i===days.length-1){ctx.fillStyle="#f9a8d4";ctx.fillText(d.slice(8)+"/"+d.slice(5,7),x-6,H-12)}
    });
    $("legend").innerHTML=roles.map(function(r){return '<span><i style="background:'+COL[r]+'"></i>'+esc(LAB[r])+'</span>'}).join("");
  }

  function render(d){
    var st=$("status"),em=d.emissions;
    st.className="status "+(em.live?"on":"off");
    st.innerHTML=em.live?"Premi attivi dal "+esc(d.calendar.startRome)+" (ora di Roma). "+esc(em.schedule||""):"Premi fermi: "+esc(em.stop||"emissioni spente")+". I punti continuano a essere calcolati.";
    var p=d.profiles,br=p.byRole;
    $("k-prof").textContent=nf(p.total);$("k-ver").textContent=nf(p.verified);
    $("k-dom").textContent=nf(p.dominantActive);$("k-dom2").textContent=nf(p.dominantVerified)+" verificati in tutto · x"+String(d.rules.dominantMultiplier).replace(".",",")+" sui punti";
    $("k-sub").textContent=nf((br.fedele.active||0)+(br.curioso.active||0)+(br.slave.active||0));
    if(d.fund&&d.fund.velvet!=null){$("k-fund").textContent=nf(d.fund.velvet);$("k-fund2").innerHTML='<a href="https://solscan.io/account/'+esc(d.fund.address)+'" target="_blank" rel="noopener">'+esc(d.fund.address.slice(0,4)+"…"+d.fund.address.slice(-4))+'</a> · '+nf(d.fund.sol,4)+" SOL"}
    else{$("k-fund").textContent="n/d";$("k-fund2").textContent="RPC non raggiungibile ora"}
    var w=d.week||{};
    $("k-week").textContent=d.calendar.weekNo?("n. "+d.calendar.weekNo):"—";$("k-week2").textContent="settimana "+(w.id||"")+" · semestre "+((d.calendar.semesterIndex||0)+1);
    $("k-pool").textContent=nf(w.pool);$("k-pool2").textContent=(w.frac<1?"prima settimana, quota "+Math.round(w.frac*100)+"% · ":"")+"max "+nf(w.perProfileMax)+" a profilo";
    $("k-quota").textContent=w.eligible?nf(w.perActiveIfEqual):"—";$("k-quota2").textContent=w.eligible?w.eligible+" profili idonei, a parità di punti":"nessun profilo idoneo per ora";
    chart(d.series);
    $("roles").innerHTML=["mistress","fedele","curioso","slave"].map(function(r){var o=br[r];return '<div class="card role"><b style="color:'+COL[r]+'">'+esc(LAB[r])+'</b>'+nf(o.profiles)+" profili · "+nf(o.verified)+" verificati · "+nf(o.active)+" attivi<br>"+nf(o.points)+' punti base totali<div class="bar"><i style="width:'+(p.total?Math.round(o.profiles/p.total*100):0)+'%"></i></div></div>'}).join("");
    var lb=d.leaderboard||[];
    $("lead").innerHTML=lb.length?lb.map(function(x){return "<tr><td><code>"+esc(x.id)+"</code></td><td>"+esc(x.roleLabel)+"</td><td>"+nf(x.base)+"</td><td>x"+String(x.x).replace(".",",")+"</td><td><b>"+nf(x.points,2)+"</b></td><td>"+(x.eligible?nf(x.estimate):"—")+"</td><td>"+(x.eligible?'<span class="st on">idoneo</span>':'<span class="st wait">'+esc(x.reason)+"</span>")+"</td></tr>"}).join(""):'<tr><td colspan="7" class="note">Nessun punto in questa settimana. Il primo invito accolto o la prima verifica compaiono qui.</td></tr>';
    var cal=d.calendar,sems=cal.semesters||[];
    $("cal").innerHTML=sems.map(function(s,i){var cur=i===cal.semesterIndex,sent=cur&&w.semesterSent?w.semesterSent:0;return '<div style="margin:8px 0"><b style="color:#fff">'+esc(s.label)+(cur?' <span class="st on">in corso</span>':'')+'</b> · tetto '+nf(s.capVelvet)+" VELVET · pool settimanale max "+nf(s.weeklyPoolMax)+" · max a profilo "+nf(s.weeklyPerProfileMax)+(cur?" · inviati "+nf(sent):"")+'<div class="bar"><i style="width:'+(s.capVelvet?Math.min(100,sent/s.capVelvet*100):0)+'%"></i></div></div>'}).join("");
    $("cal-note").textContent="Inizio "+(cal.startRome||"—")+" (ora di Roma), 24 mesi in settimane da lunedì. Le quote non assegnate restano nel fondo.";
    var R=d.rules,P=R.points;
    $("pts").innerHTML=[["Invito accolto",P.invite_accepted],["L'invitato si verifica","+"+P.invitee_verified],["Propria verifica (una volta)",P.profile_verified],["Opera zNFT certificata",P.work_certified],["Quest ZQuest fatta (max "+R.questWeeklyMax+"/sett.)",P.quest_done],["RSVP stanza o evento",P.stage_rsvp],["Codice Zlang nell'IDE","non tracciabile: 0"]].map(function(r){return "<tr><td>"+esc(r[0])+"</td><td>"+esc(r[1])+"</td></tr>"}).join("");
    var tiers=(R.holderTiers||[]).map(function(t){return "+"+Math.round(t.bonus*100)+"% da "+nf(t.minVelvet)}).join(", ");
    $("mult").innerHTML=["<b>Attivo x"+R.activeMultiplier+"</b>: verificato e, negli ultimi "+R.activeWindowDays+" giorni, almeno un invito accolto o un'opera certificata.","<b>Mistress/Master verificati x"+String(R.dominantMultiplier).replace(".",",")+"</b> sui punti attività: più Mistress e Master contribuiscono, più il miner produce.","<b>Bonus holder a scaglioni</b>: "+esc(tiers)+" VELVET sul wallet collegato con firma, massimo +"+Math.round(R.holderBonusMax*100)+"%. Mai proporzionale al saldo e solo se ci sono punti attività.","Moltiplica i punti, non i VELVET: la quota resta dentro il pool della settimana e il tetto del "+R.weeklyCapPercent+"% a profilo."].map(function(x){return "<li>"+x+"</li>"}).join("");
    $("elig").innerHTML=["ID Radar <code>OV-XXXX-VELVET</code> esistente e verificato","wallet collegato al Radar con Phantom (firma)","punti reali nella settimana","il wallet ha già un conto VELVET","il fondatore e le AI ufficiali non vengono pagati"].map(function(x){return "<li>"+x+"</li>"}).join("");
    $("sybil").innerHTML=["un ID per persona, un wallet per ID","inviti con limite per ruolo","punti pieni solo quando l'invitato si verifica","ID cancellato = punti revocati, anche per chi l'ha invitato","tetto settimanale a profilo e tetto per semestre"].map(function(x){return "<li>"+x+"</li>"}).join("");
    var rg=d.register,rows=[];
    (rg.payouts||[]).forEach(function(x){var s=STL[x.status]||[x.status,"wait"];rows.push("<tr><td>"+esc(x.week)+"</td><td><code>"+esc(x.ovid)+"</code></td><td>"+(x.amount?nf(x.amount):"—")+'</td><td><span class="st '+s[1]+'">'+esc(s[0])+"</span>"+(x.reason?' <span class="note">'+esc(x.reason)+"</span>":"")+"</td><td>"+(x.solscan?'<a href="'+esc(x.solscan)+'" target="_blank" rel="noopener">Solscan</a>':"—")+"</td></tr>")});
    (rg.batches||[]).forEach(function(b){if((rg.payouts||[]).some(function(x){return x.week===b.week}))return;var s=STL[b.status]||[b.status,"wait"];rows.push("<tr><td>"+esc(b.week)+'</td><td>—</td><td>—</td><td><span class="st '+s[1]+'">'+esc(s[0])+"</span> "+'<span class="note">'+esc(b.note||"")+"</span></td><td>—</td></tr>")});
    $("reg").innerHTML=rows.length?rows.join(""):'<tr><td colspan="5" class="note">Ancora nessuna settimana chiusa. La prima chiusura è lunedì alle 00:10 (ora di Roma).</td></tr>';
    $("reg-note").textContent="Totale inviato dal fondo: "+nf(rg.totalSent)+" VELVET. Ogni invio parte solo dal fondo merito, dopo una simulazione, ed è verificabile su Solscan.";
  }

  function renderOv(o){
    var a=function(x){return x?'<code>'+esc(x.slice(0,4)+"…"+x.slice(-4))+"</code>":'<span class="st on">revocata</span>'};
    $("ovt").innerHTML=[["Mint",'<a href="https://solscan.io/token/'+esc(o.mint)+'" target="_blank" rel="noopener">'+esc(o.mint.slice(0,6)+"…"+o.mint.slice(-6))+"</a>"],["Programma",esc(o.program)+" · "+o.decimals+" decimali"],["Offerta totale",nf(o.supply)+" VELVET"],["Mint authority",a(o.mintAuthority)],["Freeze authority",a(o.freezeAuthority)],["Conti con saldo",o.accounts?nf(o.accounts.withBalance)+" (su "+nf(o.accounts.total)+" conti token)":"n/d"],["Estensioni",esc((o.extensions||[]).join(", ")||"nessuna")],["Letto",new Date(o.readAt*1000).toLocaleString("it-IT",{timeZone:"Europe/Rome"})+" (Roma)"]].map(function(r){return "<tr><td>"+r[0]+"</td><td>"+r[1]+"</td></tr>"}).join("");
    var L=(o.largest||[]).slice(0,8);
    $("ovacc").innerHTML=L.length?L.map(function(x){return "<tr><td>"+esc(x.label||((x.owner||x.address).slice(0,4)+"…"+(x.owner||x.address).slice(-4)))+"</td><td>"+nf(x.velvet)+" · "+String(x.pct).replace(".",",")+"%</td></tr>"}).join(""):"<tr><td>n/d</td></tr>";
  }
  function renderEv(e){
    $("ev").innerHTML=(e.events||[]).slice(0,25).map(function(x){return "<tr><td>"+esc(x.tsRome)+"</td><td>"+esc(EVL[x.type]||x.type)+"</td><td>"+esc(x.source)+"</td><td><code>"+esc(x.actor&&/^OV-/.test(x.actor)?x.actor:(x.actor?"esterno":"—"))+"</code></td></tr>"}).join("")||'<tr><td colspan="4" class="note">Nessun evento.</td></tr>';
  }
  function renderMe(){
    var box=$("me"),tok="";try{tok=localStorage.getItem("ov_radar_token_v1")||""}catch(e){}
    if(!tok){box.innerHTML='<p class="note">Entra nel Radar per vedere i tuoi punti, i moltiplicatori e gli inviti rimasti.</p><a class="btn" href="/radar/">Accedi al Radar</a>';return}
    get("/merito/api/me",{"X-Radar-Token":tok}).then(function(m){box.innerHTML=window.OVMerito.card(m)}).catch(function(){box.innerHTML='<p class="note">Sessione Radar scaduta o non valida.</p><a class="btn" href="/radar/">Accedi di nuovo</a>'});
  }
  function load(){
    get("/merito/api/summary").then(render).catch(function(){$("status").textContent="Il servizio merito non risponde ora, riprovo tra poco."});
    get("/zcomm/api/events?limit=25").then(renderEv).catch(function(){});
  }
  load();setInterval(load,30000);renderMe();
  get("/merito/api/ov").then(renderOv).catch(function(){$("ovt").innerHTML="<tr><td>RPC non raggiungibile ora</td></tr>"});
})();
