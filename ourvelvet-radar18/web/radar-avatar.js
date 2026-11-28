/* OurVelvet Radar 18+ · avatar ZNFT-style generati (SVG vettoriali, personaggi adulti stilizzati, nessuna foto).
   Stesso stile fumettoso dei personaggi del sito (contorno scuro, colori piatti, oro). Accessori morbidi e non espliciti. © 2026 ZDOS1.3 */
(function () {
  "use strict";
  function hash(str) { var h = 1779033703 ^ str.length; for (var i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; } return function () { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return (h ^= h >>> 16) >>> 0; }; }
  function rngFrom(seed) { var s = hash(String(seed))(); return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function pick(r, a) { return a[Math.floor(r() * a.length)]; }
  var INK = "#0f0409", GOLD = "#f5c36c";
  /* pelli “da fantasia”: colori piatti non fotografici */
  var SKIN = [["#ffc2d6", "#f7a1bf"], ["#d9c2ff", "#bda0f5"], ["#aeeaf5", "#86d6e6"], ["#ffe29a", "#f5c864"], ["#ffb48a", "#f0925f"], ["#b9f0d0", "#8ddcb0"], ["#f7c9a8", "#e8a67c"], ["#c9a27e", "#a9805c"]];
  var HAIR = ["#2a0c1a", "#7c1d3c", "#e11d5a", "#a855f7", "#22d3ee", "#fbbf24", "#f8fafc", "#1e3a8a", "#fb7185", "#10b981"];
  var MASK = ["#3a0d22", "#e11d5a", "#7c3aed", "#0f766e", "#b45309", "#111827"];
  var SHIRT = ["#3a0d22", "#4c1d95", "#831843", "#0f3a4a", "#5b1a1a", "#1f2937"];
  var ROLES = { Mistress: "m", Master: "M", Slave: "s", Switch: "w", Curious: "c" };
  var GADGETS = ["paddle", "wand", "feather", "cuffs", "ribbon", "key", "rose", "bell"];

  function gadget(kind, c) {
    var s = 'stroke="' + INK + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';
    if (kind === "paddle") return '<rect x="-2.2" y="2" width="4.4" height="9" rx="2" fill="' + c + '" ' + s + '/><path d="M0 -9 C-8 -9 -8 -1 0 3 C8 -1 8 -9 0 -9 Z" fill="#ff9cc2" ' + s + '/>';
    if (kind === "wand") return '<rect x="-1.8" y="-1" width="3.6" height="13" rx="1.8" fill="' + c + '" ' + s + '/><path d="M0 -12 l2.6 5.2 5.6 .8 -4 4 1 5.6 -5.2 -2.7 -5.2 2.7 1 -5.6 -4 -4 5.6 -.8 Z" fill="#fde047" ' + s + '/>';
    if (kind === "feather") return '<path d="M-7 10 C-8 -2 0 -11 8 -11 C8 -2 2 7 -7 10 Z" fill="' + c + '" ' + s + '/><path d="M-7 10 L5 -7" fill="none" stroke="' + INK + '" stroke-width="1.6" stroke-linecap="round"/>';
    if (kind === "cuffs") return '<circle cx="-5" cy="0" r="5" fill="none" stroke="' + GOLD + '" stroke-width="3"/><circle cx="5" cy="0" r="5" fill="none" stroke="' + GOLD + '" stroke-width="3"/><path d="M-1 0 H1" stroke="' + INK + '" stroke-width="2"/>';
    if (kind === "ribbon") return '<path d="M0 0 L-9 -6 V6 Z M0 0 L9 -6 V6 Z" fill="' + c + '" ' + s + '/><circle r="2.8" fill="' + GOLD + '" ' + s + '/>';
    if (kind === "key") return '<circle cx="0" cy="-6" r="4.6" fill="none" stroke="' + GOLD + '" stroke-width="3"/><path d="M0 -1.4 V11 M0 7 H4 M0 10.5 H3" fill="none" stroke="' + GOLD + '" stroke-width="2.8"/>';
    if (kind === "rose") return '<circle r="6.4" fill="' + c + '" ' + s + '/><path d="M-3 -1 Q0 -5 3 -1 Q0 3 -3 -1 Z" fill="none" stroke="' + INK + '" stroke-width="1.5"/><path d="M0 6 V13" stroke="#16a34a" stroke-width="2.6" stroke-linecap="round"/>';
    return '<path d="M-6 -2 C-6 -9 6 -9 6 -2 V4 H-6 Z" fill="' + GOLD + '" ' + s + '/><circle cy="7" r="2.4" fill="' + c + '" ' + s + '/>';
  }

  function svg(seed, role) {
    var r = rngFrom(seed + "|" + role), code = ROLES[role] || "c";
    var sk = pick(r, SKIN), hair = pick(r, HAIR), mask = pick(r, MASK), shirt = pick(r, SHIRT), acc = pick(r, ["#fb7185", "#22d3ee", "#a855f7", "#fbbf24", "#34d399"]);
    var hairStyle = pick(r, ["long", "bob", "quiff", "curls", "bun", "slick", "mohawk", "wave"]);
    var s = 'stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';
    var g = "", back = "", front = "";
    /* sfondo */
    var bgA = pick(r, ["#4a1030", "#2b1245", "#0e3c48", "#4a2410", "#3a0d22"]);
    g += '<rect width="80" height="96" rx="14" fill="' + bgA + '"/><circle cx="40" cy="44" r="36" fill="rgba(255,255,255,.07)"/>';
    for (var i = 0; i < 5; i++) { var sx = 6 + r() * 68, sy = 6 + r() * 40; g += '<circle class="rv-tw" cx="' + sx.toFixed(1) + '" cy="' + sy.toFixed(1) + '" r="' + (0.8 + r() * 1.1).toFixed(1) + '" fill="' + pick(r, ["#fde68a", "#ff6ba9", "#67e8f9"]) + '" opacity=".8"/>'; }
    /* capelli dietro */
    if (hairStyle === "long" || hairStyle === "wave") back += '<path d="M21 40 C14 60 16 78 24 84 L56 84 C64 78 66 60 59 40 Z" fill="' + hair + '" ' + s + '/>';
    if (hairStyle === "bob") back += '<path d="M21 36 C16 54 18 62 24 64 L56 64 C62 62 64 54 59 36 Z" fill="' + hair + '" ' + s + '/>';
    if (hairStyle === "bun") back += '<circle cx="40" cy="12" r="8" fill="' + hair + '" ' + s + '/>';
    /* spalle + collo */
    g += back;
    g += '<path d="M6 96 Q8 70 40 66 Q72 70 74 96 Z" fill="' + shirt + '" ' + s + '/><path d="M30 67 L40 80 L50 67" fill="none" stroke="' + GOLD + '" stroke-width="2.2" stroke-linejoin="round"/>';
    g += '<rect x="33" y="54" width="14" height="14" rx="5" fill="' + sk[1] + '" ' + s + '/>';
    /* testa adulta: mandibola marcata */
    g += '<path d="M23 38 C23 22 31 18 40 18 C49 18 57 22 57 38 C57 52 52 62 40 62 C28 62 23 52 23 38 Z" fill="' + sk[0] + '" ' + s + '/>';
    g += '<ellipse cx="22.4" cy="42" rx="2.6" ry="4" fill="' + sk[0] + '" ' + s + '/><ellipse cx="57.6" cy="42" rx="2.6" ry="4" fill="' + sk[0] + '" ' + s + '/>';
    /* guance */
    g += '<ellipse cx="29" cy="48" rx="3.6" ry="2.2" fill="#ff6ba9" opacity=".45"/><ellipse cx="51" cy="48" rx="3.6" ry="2.2" fill="#ff6ba9" opacity=".45"/>';
    /* maschera velluto (domino) */
    var hasMask = code === "w" || r() < 0.62;
    var eyeY = 38;
    if (hasMask) {
      var mk2 = code === "w" ? pick(r, MASK) : mask;
      g += '<path d="M22 34 C28 30 34 33 40 35 C46 33 52 30 58 34 C58 43 52 45 47 44 C43 44 42 40 40 40 C38 40 37 44 33 44 C28 45 22 43 22 34 Z" fill="' + (code === "w" ? mk2 : mask) + '" ' + s + '/>';
      if (code === "w") g += '<path d="M40 35 C46 33 52 30 58 34 C58 43 52 45 47 44 C43 44 42 40 40 40 Z" fill="' + mk2 + '" ' + s + '/><path d="M22 34 C28 30 34 33 40 35 L40 40 C38 40 37 44 33 44 C28 45 22 43 22 34 Z" fill="' + pick(r, ["#fbbf24", "#e11d5a", "#0891b2"]) + '" ' + s + '/>';
      g += '<path d="M24 35 C29 32 34 35 40 36.5 C46 35 51 32 56 35" fill="none" stroke="' + GOLD + '" stroke-width="1.4" stroke-linecap="round"/>';
    }
    /* occhi: sguardo sicuro, palpebre a mezz’asta */
    g += '<g class="rv-eyes"><path d="M27 ' + eyeY + ' Q31.5 33.6 36 ' + eyeY + ' Q31.5 41.6 27 ' + eyeY + ' Z" fill="#fff" ' + s.replace("2.4", "1.8") + '/><path d="M44 ' + eyeY + ' Q48.5 33.6 53 ' + eyeY + ' Q48.5 41.6 44 ' + eyeY + ' Z" fill="#fff" ' + s.replace("2.4", "1.8") + '/>' +
      '<circle cx="32" cy="' + (eyeY + 0.3) + '" r="2.3" fill="' + pick(r, ["#0891b2", "#7c3aed", "#b45309", "#047857", INK]) + '"/><circle cx="49" cy="' + (eyeY + 0.3) + '" r="2.3" fill="' + pick(r, ["#0891b2", "#7c3aed", "#b45309", "#047857", INK]) + '"/><circle cx="32.8" cy="' + (eyeY - 0.5) + '" r=".8" fill="#fff"/><circle cx="49.8" cy="' + (eyeY - 0.5) + '" r=".8" fill="#fff"/></g>';
    g += '<path d="M26 ' + (eyeY - 3.6) + ' Q31.5 ' + (eyeY - 6.6) + ' 37 ' + (eyeY - 3.6) + ' M43 ' + (eyeY - 3.6) + ' Q48.5 ' + (eyeY - 6.6) + ' 54 ' + (eyeY - 3.6) + '" fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/>';
    /* naso */
    g += '<path d="M40 40 Q38.6 46 41.6 47" fill="none" stroke="' + INK + '" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>';
    /* bocca: sorriso sicuro */
    var lip = (code === "m" || r() < 0.4) ? "#be123c" : "#9f1239";
    g += '<path d="M33 53 Q40 58.4 47 53 Q40 55 33 53 Z" fill="' + lip + '" ' + s.replace("2.4", "1.8") + '/>';
    /* barba/baffi */
    var fh = code === "M" ? r() < 0.8 : (code === "s" || code === "w" || code === "c") ? r() < 0.28 : false;
    if (fh) { var bt = pick(r, ["stub", "mus", "goatee"]); if (bt === "mus") g += '<path d="M31 51 Q35.5 48 40 50 Q44.5 48 49 51 Q44.5 50.4 40 52 Q35.5 50.4 31 51 Z" fill="' + hair + '" ' + s.replace("2.4", "1.6") + '/>'; else if (bt === "goatee") g += '<path d="M36 58 Q40 66 44 58 Q40 60 36 58 Z" fill="' + hair + '" ' + s.replace("2.4", "1.6") + '/>'; else g += '<path d="M25 46 Q27 60 40 62 Q53 60 55 46 Q51 56 40 57 Q29 56 25 46 Z" fill="' + hair + '" opacity=".55"/>'; }
    /* capelli davanti */
    if (hairStyle === "long" || hairStyle === "wave" || hairStyle === "bob") front += '<path d="M22 38 C20 22 30 14 40 14 C51 14 60 22 58 38 C56 30 50 24 44 24 C38 28 30 28 24 33 Z" fill="' + hair + '" ' + s + '/>';
    else if (hairStyle === "quiff") front += '<path d="M23 34 C20 18 32 10 44 12 C56 12 62 22 57 34 C54 26 48 22 40 22 C32 22 26 26 23 34 Z" fill="' + hair + '" ' + s + '/><path d="M30 16 C34 6 48 6 52 14" fill="' + hair + '" ' + s + '/>';
    else if (hairStyle === "curls") front += '<path d="M22 36 C14 24 22 12 32 14 C34 8 46 8 48 14 C58 12 66 24 58 36 C56 28 50 24 40 24 C30 24 24 28 22 36 Z" fill="' + hair + '" ' + s + '/><circle cx="24" cy="22" r="5" fill="' + hair + '" ' + s + '/><circle cx="56" cy="22" r="5" fill="' + hair + '" ' + s + '/>';
    else if (hairStyle === "bun") front += '<path d="M22 36 C20 22 30 16 40 16 C50 16 60 22 58 36 C54 26 48 24 40 24 C32 24 26 26 22 36 Z" fill="' + hair + '" ' + s + '/>';
    else if (hairStyle === "slick") front += '<path d="M22 36 C20 20 32 12 42 14 C54 14 60 24 58 36 C54 24 44 20 34 24 C28 26 24 30 22 36 Z" fill="' + hair + '" ' + s + '/>';
    else front += '<path d="M33 18 L40 4 L47 18 Q40 14 33 18 Z" fill="' + hair + '" ' + s + '/><path d="M22 36 C20 24 28 18 34 18 L46 18 C52 18 60 24 58 36 C54 28 48 24 40 24 C32 24 26 28 22 36 Z" fill="' + hair + '" ' + s + '/>';
    g += front;
    /* collare / papillon / corona / cappello in base al ruolo */
    var topAcc = "";
    if (code === "m") topAcc = '<path d="M26 18 L29 6 L35 13 L40 3 L45 13 L51 6 L54 18 Z" fill="' + GOLD + '" ' + s + '/><circle cx="40" cy="9.4" r="1.8" fill="#e11d5a"/>';
    else if (code === "M") topAcc = pick(r, ['<path d="M25 18 H55 L53 20 H27 Z" fill="' + INK + '" ' + s + '/><path d="M29 18 V5 H51 V18 Z" fill="#1f1f2e" ' + s + '/><rect x="29" y="13" width="22" height="3.4" fill="' + acc + '"/>', '<path d="M24 20 C24 8 56 8 56 20 Z" fill="#1f1f2e" ' + s + '/><path d="M20 20 H60" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>']);
    else if (code === "s") topAcc = pick(r, ['', '<path d="M30 18 Q40 10 50 18" fill="none" stroke="' + acc + '" stroke-width="3" stroke-linecap="round"/>']);
    else if (code === "w") topAcc = '<path d="M28 18 L26 8 L34 14 Z M52 18 L54 8 L46 14 Z" fill="' + acc + '" ' + s + '/>';
    else topAcc = '<g class="rv-bob"><path d="M62 10 Q62 4 68 4 Q74 4 74 9 Q74 13 69 14 V16" fill="none" stroke="#fde047" stroke-width="3" stroke-linecap="round"/><circle cx="69" cy="21" r="1.8" fill="#fde047"/></g>';
    g += topAcc;
    var collar = code === "s" || r() < 0.5;
    if (collar) g += '<path d="M31 64 Q40 70 49 64 L49 60 Q40 66 31 60 Z" fill="' + acc + '" ' + s.replace("2.4", "1.8") + '/><circle cx="40" cy="68" r="2.8" fill="none" stroke="' + GOLD + '" stroke-width="2"/>';
    else if (code === "M") g += '<path d="M40 70 L33 66 V74 Z M40 70 L47 66 V74 Z" fill="' + acc + '" ' + s.replace("2.4", "1.8") + '/><circle cx="40" cy="70" r="2" fill="' + GOLD + '"/>';
    /* piuma che ondeggia */
    if (r() < 0.55) g += '<g class="rv-feather" transform="translate(' + (r() < 0.5 ? "10" : "70") + ' 34) rotate(' + (r() < 0.5 ? -20 : 20) + ')">' + gadget("feather", pick(r, ["#ff9cc2", "#a5f3fc", "#fde68a", "#d8b4fe"])) + "</g>";
    /* bracciali-cuffs in basso */
    if (r() < 0.55) g += '<g transform="translate(12 90)"><ellipse rx="7" ry="3.2" fill="none" stroke="' + GOLD + '" stroke-width="2.6"/></g><g transform="translate(68 90)"><ellipse rx="7" ry="3.2" fill="none" stroke="' + GOLD + '" stroke-width="2.6"/></g>';
    /* gadget animato: oggetto cartoon morbido */
    var gk = pick(r, GADGETS);
    g += '<g class="rv-gad" transform="translate(' + (r() < 0.5 ? 14 : 66) + ' ' + (68 + Math.floor(r() * 8)) + ') scale(1.15)">' + gadget(gk, acc) + "</g>";
    return '<svg class="rv-svg" viewBox="0 0 80 96" role="img" aria-label="Avatar generato (personaggio adulto stilizzato)">' + g + "</svg>";
  }
  window.RvAvatar = { svg: svg, roles: Object.keys(ROLES) };
})();
