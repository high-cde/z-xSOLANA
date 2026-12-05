/* ZDESK · «Accedi con X» nell'area di accesso del piano Pro. Overlay: non tocca i file core.
   L'accesso avviene su x-zdos.it (cookie di sessione condiviso su .x-zdos.it), poi si torna qui. © 2026 ZDOS1.3 */
(function () {
  var box = document.getElementById('v2-login');
  if (!box || !window.fetch) return;
  var wrap = document.createElement('div');
  wrap.className = 'fm-box';
  wrap.style.marginTop = '12px';
  var out = document.createElement('p'); out.className = 'hint'; out.setAttribute('role', 'status');
  var a = document.createElement('a'); a.className = 'btn'; a.textContent = 'Accedi con X';
  a.href = 'https://x-zdos.it/auth/x/login?next=' + encodeURIComponent('https://zdesk.x-zdos.it/?tab=pro');
  var note = document.createElement('p'); note.className = 'hint'; note.textContent = 'Sola lettura: nessun post a tuo nome. L’abbonamento Pro resta legato al wallet che firma.';
  wrap.appendChild(a); wrap.appendChild(out); wrap.appendChild(note);
  var anchor = box.querySelector('.fm-box');
  if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(wrap, anchor.nextSibling); else box.appendChild(wrap);
  fetch('https://x-zdos.it/auth/x/me', { credentials: 'include' }).then(function (r) { return r.json(); }).then(function (m) {
    if (m && m.autenticato) { a.textContent = '𝕏 @' + m.username; a.href = 'https://x-zdos.it/auth/x/'; out.textContent = 'Accesso con X attivo.'; }
  }).catch(function () {});
})();
