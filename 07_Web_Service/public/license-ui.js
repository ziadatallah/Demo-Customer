/**
 * License period of an installed Customer app (owner, 8 December 2026; server: auth/license.js).
 *
 * Help -> License shows the license ID, the last day the app may generate new documents and the codes it holds, and
 * takes a new license code from MX Aero (an Admin of the app pastes it). A bar above the tabs says when the period
 * ends within 30 days, and, once it has ended (or the computer's clock is set back), that new documents cannot be
 * generated until a new code is entered. Nothing shows in Admin and Demo apps, in sites hosted by MX Aero, or in apps
 * created before license codes.
 */
(() => {
  const $ = id => document.getElementById(id);
  const auth = () => (typeof authHeaders === 'function' ? authHeaders() : {});
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const day = iso => { const d = new Date(`${iso}T12:00:00Z`); return Number.isNaN(+d) ? iso : d.toLocaleDateString(undefined, {year: 'numeric', month: 'long', day: 'numeric'}); };
  let last = null;

  async function ask(url, options = {}) {
    const r = await fetch(url, {...options, headers: {...auth(), ...(options.body ? {'Content-Type': 'application/json'} : {})}});
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || 'The license could not be read.');
    return body;
  }

  function bar(s) {
    const el = $('licenseNotice'); if (!el) return;
    if (!s?.enforced || !(s.message || s.warn)) { el.classList.add('hidden'); return; }
    el.className = `update-notice${s.message ? ' update-notice-critical' : ''}`;
    el.innerHTML = `<div class="update-notice-text">${s.message
      ? `<b>License</b><span class="update-notice-must">${esc(s.message)}</span>`
      : `<b>License period ends ${esc(day(s.until))}</b><span class="update-notice-summary">${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'} left. New documents cannot be generated after that date until the new license code from MX Aero is entered in Help → License.</span>`}</div>
      <div class="update-notice-actions"><button type="button" class="secondary" id="licenseNoticeOpen">Enter a license code</button></div>`;
    $('licenseNoticeOpen').onclick = () => open();
  }

  async function refresh() {
    if (!$('accessCallout')?.classList.contains('hidden')) return;
    try { last = await ask('/api/license'); } catch { return; }
    $('topMenuLicense')?.classList.toggle('hidden', !last.enforced);
    bar(last);
  }

  function open() {
    if (typeof closeMenus === 'function') closeMenus();
    let dlg = $('licenseDialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'licenseDialog';
      dlg.className = 'license-dialog';
      dlg.setAttribute('aria-labelledby', 'licenseDialogTitle');
      document.body.appendChild(dlg);
    }
    const s = last || {};
    const codes = (s.codes || []).slice().sort((a, b) => (a.until < b.until ? 1 : -1));
    dlg.innerHTML = `<h2 id="licenseDialogTitle">License</h2>
      <dl class="license-facts"><dt>License ID</dt><dd>${esc(s.licenseId || '—')}</dd>
        <dt>New documents until</dt><dd>${s.until ? `${esc(day(s.until))}${s.message ? '' : ` (${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'} left)`}` : 'No valid license code'}</dd></dl>
      ${s.message ? `<p class="license-problem">${esc(s.message)}</p>` : ''}
      ${codes.length ? `<p class="hint">License codes held: ${codes.map(c => `${esc(day(c.from))} to ${esc(day(c.until))}`).join('; ')}.</p>` : ''}
      <label for="licenseCodeInput"><b>New license code</b></label>
      <p class="hint">Paste the whole code MX Aero sent you; it starts with ACTA-LIC. It needs no internet connection. When the license period ends, reading the configuration, Config Data and Documents keep working; only generating new documents stops.</p>
      <textarea id="licenseCodeInput" rows="3" spellcheck="false" autocomplete="off"></textarea>
      <p class="license-status" id="licenseDialogStatus" role="status" aria-live="polite"></p>
      <div class="license-actions"><button type="button" id="licenseDialogSave">Enter code</button><button type="button" class="secondary" id="licenseDialogClose">Close</button></div>`;
    $('licenseDialogClose').onclick = () => dlg.close();
    $('licenseDialogSave').onclick = async () => {
      const out = $('licenseDialogStatus'), code = $('licenseCodeInput').value.trim();
      if (!code) { out.textContent = 'Paste the license code first.'; return; }
      try {
        last = await ask('/api/license/code', {method: 'POST', body: JSON.stringify({code})});
        bar(last);
        out.textContent = `License code entered. New documents can be generated until ${day(last.until)}.`;
        $('licenseCodeInput').value = '';
      } catch (error) { out.textContent = error.message; }
    };
    if (!dlg.open) dlg.showModal();
    $('licenseCodeInput').focus();
  }

  window.licenseUI = {refresh, open, status: () => last};
  document.addEventListener('DOMContentLoaded', () => {
    $('topMenuLicense')?.addEventListener('click', e => { e.stopPropagation(); open(); });
    window.isafEditionReady?.then(h => { if (h.edition === 'customer') setTimeout(refresh, 1200); });
  });
})();
