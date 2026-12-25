// First step: read the settings, then choose light, pretty or list-only before any 3D code loads.
// A PC that draws 3D with the processor (no graphics card) never starts the 3D: it gets a plain list.
import { cfg, loadCfg, set, status } from './cfg.js';
import { t, page } from './i18n.js';
import { fit, spend } from './ui.js';
const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search);
let gpu = ''; try { const g = document.createElement('canvas').getContext('webgl2'); if (g) { const d = g.getExtension('WEBGL_debug_renderer_info'); gpu = String(g.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : g.RENDERER)) || 'webgl'; g.getExtension('WEBGL_lose_context')?.loseContext(); } } catch { /* no 3D */ }
const soft = Q.has('list') || !gpu || /swiftshader|llvmpipe|softpipe|basic render|software/i.test(gpu);
try { await loadCfg(); } catch (e) { console.error('config', e); }
page(); fit(); const light = !(Q.has('full') || (cfg.settings.mode === 'pretty' && !Q.has('lite'))); window.office = { light, gpu };
const vb = $('viewBtn'), vm = $('viewMenu');
vb.onclick = (e) => { e.stopPropagation(); const on = vm.hidden; vm.hidden = !on; vb.setAttribute('aria-expanded', String(on)); if (!on) return; const r = vb.getBoundingClientRect(); vm.style.top = Math.round(r.bottom + 8) + 'px'; vm.style.right = Math.round(innerWidth - r.right) + 'px'; };
addEventListener('click', (e) => { if (vb.contains(e.target) || vm.contains(e.target)) return; vm.hidden = true; vb.setAttribute('aria-expanded', 'false'); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !vm.hidden) { vm.hidden = true; vb.setAttribute('aria-expanded', 'false'); e.stopPropagation(); } });
document.body.classList.toggle('light', light || soft); const b = $('mode'); b.textContent = t(light ? 'light' : 'pretty');
b.onclick = async () => { await set({ mode: light ? 'pretty' : 'light' }).catch(() => {}); location.href = '/'; };
if (soft) list(); else import('./main.js');

function list() {
  document.body.classList.add('plain'); $('live').before($('spend')); $('spend').disabled = true; const el = (n, x, k) => { const e = document.createElement(n); if (x) e.textContent = x; if (k) e.className = k; return e; }; let timer = 0;
  $('plain').hidden = false; $('load').remove(); for (const i of ['view', 'decBtn', 'walkBtn']) $(i).hidden = true;
  $('setBtn').onclick = async () => { const { settings } = await import('./settings.js'); settings(null, 'data'); };
  async function poll() {                            // no work while the window is hidden
    clearTimeout(timer); if (document.hidden) return;
    try {
      const d = await status(), all = d.groups.flatMap((g) => g.m.map((m) => ({ ...m, team: g.name }))), n = (s) => all.filter((m) => m.status === s); for (const [id, k] of [['cWork', 'working'], ['cIdle', 'idle'], ['cPaused', 'paused']]) $(id).textContent = n(k).length; $('cTotal').textContent = all.length; $('demoTag').hidden = !d.demo; spend(d.today); $('live').textContent = t('live', d.stamp); $('live').classList.remove('bad');
      const ul = el('ul'); for (const m of n('working')) { const li = el('li'); li.append(el('b', m.short), el('small', m.team), el('p', m.private ? t('secret') : m.now?.text || t('started'))); ul.append(li); } if (!ul.children.length) ul.append(el('li', t('none')));
      const care = (k, title, why) => { const L = all.filter((m) => m[k]); if (!L.length) return []; const u = el('ul'); for (const m of L) { const li = el('li'); li.append(el('b', m.short), el('small', m.team), el('p', why(m))); u.append(li); } return [el('h2', `${t(title)} ${L.length}`), u]; };
      $('plainList').replaceChildren(...care('wait', 'askYou', (m) => t(m.wait.kind === 'approve' ? 'askApprove' : 'askYou') + ' · ' + t('answerIn')), ...care('trouble', 'trouble', (m) => t({ limit: 'tLimit', error: 'tError' }[m.trouble.kind] || 'tFailed')), el('h2', `${t('working')} ${n('working').length}`), ul, el('h2', t('nOthers')), el('p', all.filter((m) => m.status !== 'working').map((m) => m.short + (m.status === 'paused' ? ` (${t('paused')})` : '')).join(' · ')));
    } catch { $('live').textContent = t('lost'); $('live').classList.add('bad'); }
    timer = setTimeout(poll, 10000);
  }
  document.addEventListener('visibilitychange', poll); poll();
}
