'use strict';
/* =========================================================
   Minhas Contas — controle de cartões e despesas (offline)
   Dados criptografados (AES-GCM, chave derivada da senha via
   PBKDF2) e guardados apenas no IndexedDB deste aparelho.
   ========================================================= */

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const money = v => (UI.hide && !UI.exporting) ? 'R$ •••••' : BRL.format(v || 0);
const r2 = v => Math.round((v || 0) * 100) / 100;
const sum = (arr, f = x => x.amount) => r2(arr.reduce((a, x) => a + (f(x) || 0), 0));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const ymOf = s => (s || '').slice(0, 7);
function addMonths(ym, n) { let [y, m] = ym.split('-').map(Number); m += n; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; return `${y}-${pad(m)}`; }
const dim = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const dayIn = (ym, d) => `${ym}-${pad(Math.min(+d || 1, dim(ym)))}`;
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const ymLabel = ym => { const [y, m] = ym.split('-'); return `${MESES[m - 1]} ${y}`; };
const ymShort = ym => { const [y, m] = ym.split('-'); return `${MESES[m - 1].slice(0, 3)}/${y.slice(2)}`; };
const fmtDate = s => s ? s.split('-').reverse().join('/') : '';
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
const keyDesc = s => norm(s).replace(/\b\d{1,2}\/\d{1,2}\b/g, '').replace(/[^A-Z0-9]/g, '');
function parseMoney(s) {
  if (typeof s === 'number') return r2(s);
  s = String(s || '').trim().replace(/[R$\s]/g, '');
  const neg = /^-|-$/.test(s); s = s.replace(/-/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const v = r2(parseFloat(s) || 0); return neg ? -v : v;
}
function parseDate(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/); if (m) { let y = m[3]; if (y.length === 2) y = '20' + y; return `${y}-${pad(m[2])}-${pad(m[1])}`; }
  return '';
}
const moneyInput = v => v ? r2(v).toFixed(2).replace('.', ',') : '';

/* ---------- ícones ---------- */
const IC = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  cal: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>',
  up: '<path d="M12 16V4M6 10l6-6 6 6"/><path d="M4 20h16"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  l: '<path d="M15 6l-6 6 6 6"/>', r: '<path d="M9 6l6 6-6 6"/>',
  check: '<path d="M5 12l5 5L20 7"/>', dl: '<path d="M12 4v12M6 10l6 6 6-6"/><path d="M4 20h16"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.6M6.6 6.6C3.8 8.4 2 12 2 12s4 7 10 7c1.7 0 3.2-.5 4.5-1.2"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="16" cy="13.5" r="1.3"/>'
};
const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[n]}</svg>`;

/* ---------- constantes ---------- */
const PALETTE = ['#0F3D3A', '#F4B13B', '#E0745E', '#2A6B66', '#C98B2B', '#A9412C', '#6E9C8F', '#E9A08F', '#7A5310', '#8FB3A9', '#B85C47', '#4D5F5C', '#D9B26F', '#16524E'];
const DEFAULT_CATS = ['Alimentação', 'Mercado', 'Transporte/Combustível', 'Moradia', 'Contas (luz, água, internet)', 'Saúde/Farmácia', 'Educação', 'Lazer', 'Vestuário', 'Assinaturas', 'Viagem', 'Pets', 'Outros'];
const INCOME_CATS = ['Salário', 'Renda extra'];
const METHODS = { cartao: 'Cartão de crédito', pix: 'Pix', boleto: 'Boleto', debito: 'Débito', dinheiro: 'Dinheiro', transferencia: 'Transferência' };
const PBKDF2_ITER = 310000;

/* ---------- armazenamento (IndexedDB) ---------- */
const DB = {
  db: null,
  open() { return new Promise((res, rej) => { const r = indexedDB.open('minhas-contas', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => { this.db = r.result; res(); }; r.onerror = () => rej(r.error); }); },
  get(k) { return new Promise((res, rej) => { const q = this.db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
  set(k, v) { return new Promise((res, rej) => { const t = this.db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); },
  clear() { return new Promise((res, rej) => { const t = this.db.transaction('kv', 'readwrite'); t.objectStore('kv').clear(); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
};

/* ---------- criptografia ---------- */
const TE = new TextEncoder(), TD = new TextDecoder();
function b64(buf) { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveKey(pass, saltB64, iter) {
  const base = await crypto.subtle.importKey('raw', TE.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(saltB64), iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptObj(key, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, TE.encode(JSON.stringify(obj))); return { iv: b64(iv), ct: b64(ct) }; }
async function decryptObj(key, box) { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct)); return JSON.parse(TD.decode(pt)); }

/* ---------- estado ---------- */
let S = null;          // dados descriptografados (só em memória)
let KEY = null;        // chave AES
let META = null;
let charts = [];
let lastAct = Date.now();
const UI = { view: 'painel', month: ymOf(todayStr()), f: null, rep: { tab: 'cat', from: addMonths(ymOf(todayStr()), -5), to: ymOf(todayStr()) }, imp: null };

function defaultData() {
  return {
    v: 1,
    settings: { autoLock: 5 },
    categories: [
      ...DEFAULT_CATS.map((n, i) => ({ id: uid() + i, name: n, color: PALETTE[i % PALETTE.length], kind: 'despesa' })),
      ...INCOME_CATS.map((n, i) => ({ id: uid() + 'r' + i, name: n, color: ['#2E7D5B', '#6E9C8F'][i], kind: 'receita' }))
    ],
    costCenters: defaultCostCenters(),
    cards: [], tx: [], invoices: {}
  };
}
function defaultCostCenters() { return [['Eu', '#0F3D3A'], ['Irmã', '#E0745E'], ['Mãe', '#F4B13B']].map(([name, color], i) => ({ id: 'cc' + i + uid(), name, color })); }
function migrate() {
  S.openings = S.openings || {}; S.invoices = S.invoices || {};
  if (!S.costCenters || !S.costCenters.length) S.costCenters = defaultCostCenters();
  const ids = new Set(S.costCenters.map(c => c.id));
  S.tx.forEach(t => { if (!ids.has(t.cc)) t.cc = S.costCenters[0].id; });
}
function defaultFilters() { return { mode: 'mes', month: UI.month, from: dayIn(addMonths(UI.month, -1), 1), to: todayStr(), kind: 'despesa', cat: '', cc: '', method: '', card: '', holder: '', status: '', parc: '', q: '' }; }

async function save() {
  try { stampChanges(); await DB.set('data', await encryptObj(KEY, S)); scheduleSync(); }
  catch (e) { console.error(e); toast('Erro ao salvar os dados!'); }
}

/* ---------- consultas ---------- */
const catById = id => S.categories.find(c => c.id === id) || { name: 'Sem categoria', color: '#9AA5A3' };
const cardById = id => S.cards.find(c => c.id === id);
/** Centro de custo padrão do portador (só se ainda existir). */
const holderCc = h => (h && h.cc && S.costCenters.some(c => c.id === h.cc)) ? h.cc : '';
const holderName = (card, hid) => { const h = card?.holders?.find(h => h.id === hid); return h ? h.name : ''; };
const isCardTx = t => t.method === 'cartao' && t.card;
const invKey = (cardId, ym) => cardId + '|' + ym;
const isPaid = t => isCardTx(t) ? !!S.invoices[invKey(t.card, ymOf(t.due))] : !!t.paid;
function statusOf(t) { if (isPaid(t)) return 'pago'; return t.due < todayStr() ? 'atrasado' : 'pendente'; }
const STATUS_LBL = { pago: ['ok', 'Pago'], atrasado: ['late', 'Atrasado'], pendente: ['pend', 'A pagar'] };
const statusChip = (st, kind) => { const [c, l] = STATUS_LBL[st]; return `<span class="chip ${c}">${kind === 'receita' ? (st === 'pago' ? 'Recebido' : 'A receber') : l}</span>`; };

/** Data de vencimento da fatura em que uma compra cai. */
function invoiceDue(card, dateStr) {
  const start = ymOf(dateStr);
  for (let k = -1; k <= 3; k++) {
    const M = addMonths(start, k);
    const closingYm = (+card.dueDay > +card.closingDay) ? M : addMonths(M, -1);
    const closing = dayIn(closingYm, card.closingDay);
    if (dateStr < closing) return dayIn(M, card.dueDay);
  }
  return dayIn(addMonths(start, 1), card.dueDay);
}
const currentInvoiceYm = card => ymOf(invoiceDue(card, todayStr()));

/** Agrupa as contas de um mês: faturas de cartão + contas avulsas. */
function billsOf(ym) {
  const items = S.tx.filter(t => t.kind === 'despesa' && ymOf(t.due) === ym);
  const out = [];
  for (const c of S.cards) {
    const its = items.filter(t => t.card === c.id && t.method === 'cartao');
    if (!its.length) continue;
    const paid = !!S.invoices[invKey(c.id, ym)];
    const due = its[0].due || dayIn(ym, c.dueDay);
    out.push({ type: 'fatura', card: c, items: its, total: sum(its), due, paid, st: paid ? 'pago' : (due < todayStr() ? 'atrasado' : 'pendente') });
  }
  for (const t of items.filter(t => !isCardTx(t))) out.push({ type: 'conta', tx: t, total: t.amount, due: t.due, paid: !!t.paid, st: statusOf(t) });
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

/* ---------- UI genérica ---------- */
function toast(msg) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
function openModal(html, wide) {
  closeModal();
  const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.id = 'modal';
  bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}">${html}</div>`;
  bg.addEventListener('mousedown', e => { if (e.target === bg) closeModal(); });
  bg.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
  document.body.appendChild(bg);
  return bg.firstElementChild;
}
function closeModal() { $('#modal')?.remove(); }
function confirmBox(msg, okLabel = 'Confirmar', danger = true) {
  return new Promise(res => {
    const m = openModal(`<h2>Confirmar</h2><p>${msg}</p><div class="actions"><button class="btn btn-ghost" data-r="0">Cancelar</button><button class="btn ${danger ? 'btn-clay' : 'btn-primary'}" data-r="1">${okLabel}</button></div>`);
    m.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { closeModal(); res(b.dataset.r === '1'); });
  });
}
function killCharts() { charts.forEach(c => c.destroy()); charts = []; }
function monthNav(act = 'month') {
  return `<div class="month-nav"><button class="icon-btn" data-act="${act}" data-d="-1" aria-label="Mês anterior">${ic('l')}</button><div class="lbl">${ymLabel(UI.month)}</div><button class="icon-btn" data-act="${act}" data-d="1" aria-label="Próximo mês">${ic('r')}</button></div>`;
}
const catOptions = (sel, kind) => S.categories.filter(c => !kind || (c.kind || 'despesa') === kind).map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
const cardOptions = sel => S.cards.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
const holderOptions = (card, sel) => (card?.holders || []).map(h => `<option value="${h.id}" ${h.id === sel ? 'selected' : ''}>${esc(h.name)}${h.extra ? ' (adicional)' : ''}</option>`).join('');
const ccById = id => S.costCenters.find(c => c.id === id) || S.costCenters[0];
const ccOptions = sel => S.costCenters.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
const ccChip = id => { const c = ccById(id); return `<span class="chip"><span class="sw" style="background:${c.color}"></span>${esc(c.name)}</span>`; };
function findCc(name, create) {
  const n = norm(name); if (!n) return null;
  let c = S.costCenters.find(c => norm(c.name) === n) || S.costCenters.find(c => norm(c.name).startsWith(n) || n.startsWith(norm(c.name)));
  if (!c && create) { c = { id: uid(), name: String(name).trim(), color: PALETTE[(S.costCenters.length * 3) % PALETTE.length] }; S.costCenters.push(c); }
  return c;
}
/** Resumo por centro de custo: despesas, receitas (depósitos) e saldo. */
function ccSummary(desp, rec) {
  return S.costCenters.map(c => {
    const d = desp.filter(t => t.cc === c.id), r = rec.filter(t => t.cc === c.id);
    return { c, desp: sum(d), n: d.length, rec: sum(r), saldo: r2(sum(d) - sum(r)) };
  }).filter(x => x.n || x.rec);
}
function ccSummaryTable(rows) {
  if (!rows.length) return '<div class="empty">Sem lançamentos.</div>';
  const me = S.costCenters[0].id;
  return `<div class="tbl-wrap" style="box-shadow:none"><table class="tbl" style="min-width:0"><thead><tr><th>Centro de custo</th><th class="r">Despesas</th><th class="r">Recebido</th><th class="r">Falta receber</th></tr></thead><tbody>
  ${rows.map(x => `<tr><td>${ccChip(x.c.id)} <span class="hint">${x.n} lanç.</span></td><td class="r num">${money(x.desp)}</td><td class="r num" style="color:var(--ok)">${money(x.rec)}</td><td class="r num"><b style="color:${x.saldo > 0 && x.c.id !== me ? 'var(--clay)' : 'inherit'}">${x.c.id === me ? '—' : money(Math.max(0, x.saldo))}</b></td></tr>`).join('')}
  </tbody></table></div>`;
}
const catChip = id => { const c = catById(id); return `<span class="chip"><span class="sw" style="background:${c.color}"></span>${esc(c.name)}</span>`; };
const parcChip = t => t.insts > 1 ? ` <span class="chip">${t.inst}/${t.insts}</span>` : '';
function methodLabel(t) {
  if (isCardTx(t)) { const c = cardById(t.card); const h = holderName(c, t.holder); return `${esc(c?.name || 'Cartão')}${h ? `<div class="hint">${esc(h)}</div>` : ''}`; }
  return METHODS[t.method] || '';
}

/* =========================================================
   LOGIN
   ========================================================= */
function failState() { try { return JSON.parse(localStorage.getItem('mc_fail') || '{"n":0,"until":0}'); } catch { return { n: 0, until: 0 }; } }
function setFail(o) { try { localStorage.setItem('mc_fail', JSON.stringify(o)); } catch { } }

function renderLock(setup) {
  killCharts(); closeModal();
  $('#root').innerHTML = `
  <div class="lock"><form class="lock-card" id="lockForm" autocomplete="off">
    <div class="logo"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="#F4B13B" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${IC.wallet}</svg></div>
    <h1>Minhas Contas</h1>
    <p>${setup ? 'Primeiro acesso: crie a senha que vai proteger seus dados. Ela não pode ser recuperada, então guarde bem.' : 'Digite sua senha para entrar.'}</p>
    <div class="field"><label>Senha</label><input class="input" type="password" id="pw1" autocomplete="${setup ? 'new-password' : 'current-password'}" required minlength="${setup ? 6 : 1}" autofocus></div>
    ${setup ? '<div class="field"><label>Confirmar senha</label><input class="input" type="password" id="pw2" autocomplete="new-password" required></div>' : ''}
    <button class="btn btn-primary btn-block" id="lockBtn" type="submit">${setup ? 'Criar senha e entrar' : 'Entrar'}</button>
    <div class="lock-err" id="lockErr"></div>
    ${!window.isSecureContext ? '<div class="lock-err">Atenção: abra o app por um endereço https:// para a criptografia funcionar.</div>' : ''}
  </form></div>`;
  $('#lockForm').onsubmit = async e => {
    e.preventDefault();
    const err = $('#lockErr'), btn = $('#lockBtn'); err.textContent = '';
    const p1 = $('#pw1').value;
    if (setup) {
      if (p1.length < 6) return err.textContent = 'Use pelo menos 6 caracteres.';
      if (p1 !== $('#pw2').value) return err.textContent = 'As senhas não conferem.';
      btn.disabled = true; btn.textContent = 'Preparando…';
      META = { v: 1, salt: b64(crypto.getRandomValues(new Uint8Array(16))), iter: PBKDF2_ITER };
      KEY = await deriveKey(p1, META.salt, META.iter);
      S = defaultData();
      await DB.set('meta', META); await save();
      navigator.storage?.persist?.();
      return enterApp();
    }
    const fs = failState();
    if (fs.until > Date.now()) return err.textContent = `Muitas tentativas. Aguarde ${Math.ceil((fs.until - Date.now()) / 1000)}s.`;
    btn.disabled = true; btn.textContent = 'Verificando…';
    try {
      const k = await deriveKey(p1, META.salt, META.iter);
      S = await decryptObj(k, await DB.get('data')); KEY = k;
      setFail({ n: 0, until: 0 });
      enterApp();
    } catch {
      const n = fs.n + 1; setFail({ n, until: n >= 5 ? Date.now() + 30000 * (n - 4) : 0 });
      btn.disabled = false; btn.textContent = 'Entrar';
      err.textContent = n >= 5 ? 'Senha incorreta. Aguarde para tentar de novo.' : 'Senha incorreta.';
      $('#pw1').select();
    }
  };
}
function lock() { clearTimeout(syncTimer); snap = null; S = null; KEY = null; UI.f = null; UI.imp = null; renderLock(false); }
function enterApp() { migrate(); snap = null; stampChanges(); setSync(S.settings.sync?.token ? 'run' : 'off'); scheduleSync(600); UI.hide = S.settings.hideOnOpen !== false; lastAct = Date.now(); UI.month = ymOf(todayStr()); UI.f = defaultFilters(); renderShell(); }
setInterval(() => { if (S && S.settings.autoLock > 0 && Date.now() - lastAct > S.settings.autoLock * 60000) lock(); }, 10000);
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true }));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && S && S.settings.hideOnOpen !== false && !UI.hide) { UI.hide = true; renderView(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S && S.settings.autoLock > 0 && Date.now() - lastAct > S.settings.autoLock * 60000) lock(); });

/* =========================================================
   SHELL / NAVEGAÇÃO
   ========================================================= */
const NAV = [['painel', 'home', 'Painel'], ['apagar', 'cal', 'Contas do mês'], ['lanc', 'list', 'Lançamentos'], ['cartoes', 'card', 'Cartões'], ['importar', 'up', 'Importar'], ['relatorios', 'chart', 'Relatórios'], ['config', 'gear', 'Ajustes']];
function renderShell() {
  $('#root').innerHTML = `<div class="app">
    <aside class="side">
      <div class="brand"><span class="dot"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${IC.wallet}</svg></span>Minhas Contas</div>
      ${NAV.map(([v, i, l]) => `<button class="nav" data-nav="${v}">${ic(i)}<span>${l}</span></button>`).join('')}
      <div class="spacer"></div>
      <button class="nav" data-act="lock">${ic('lock')}<span>Bloquear</span></button>
      <div class="side-sync hint" data-nav="config"><span class="sync-dot" id="sideDot"></span><span id="sideSync"></span></div>
    </aside>
    <main class="main" id="view"></main></div>
    <button class="eye-fab" id="eyeFab" data-act="toggleHide" aria-label="Mostrar ou ocultar valores"></button>`;
  renderView();
}
function go(v) { UI.view = v; renderView(); scrollTo(0, 0); }
function renderView() {
  if (!S) return;
  killCharts();
  document.querySelectorAll('.nav[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === UI.view));
  const fab = $('#eyeFab'); if (fab) { fab.innerHTML = ic(UI.hide ? 'eye' : 'eyeoff') + `<span>${UI.hide ? 'Mostrar valores' : 'Ocultar'}</span>`; fab.classList.toggle('on', !UI.hide); }
  const fn = { painel: vPainel, apagar: vApagar, lanc: vLanc, cartoes: vCartoes, importar: vImportar, relatorios: vRelatorios, config: vConfig }[UI.view];
  $('#view').innerHTML = fn();
  ({ painel: afterPainel, relatorios: afterRelatorios, lanc: renderTxTable }[UI.view] || (() => { }))();
}

/* =========================================================
   PAINEL
   ========================================================= */
function vPainel() {
  const ym = UI.month;
  const desp = S.tx.filter(t => t.kind === 'despesa' && ymOf(t.due) === ym);
  const rec = S.tx.filter(t => t.kind === 'receita' && ymOf(t.due) === ym);
  const total = sum(desp), pago = sum(desp.filter(isPaid)), recT = sum(rec);
  const bills = billsOf(ym);
  const byCat = groupSum(desp, t => t.cat);
  return `
  <div class="top"><div><h1>Painel</h1><div class="sub">Resumo de ${ymLabel(ym)}</div></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap">${monthNav()}<button class="btn btn-gold" data-act="newTx" data-kind="despesa">${ic('plus')}Nova despesa</button></div></div>
  <div class="kpis">
    <div class="kpi forest"><div class="lbl">Despesas do mês</div><div class="val num">${money(total)}</div></div>
    <div class="kpi sand"><div class="lbl">Já pago</div><div class="val num">${money(pago)}</div></div>
    <div class="kpi clay"><div class="lbl">A pagar</div><div class="val num">${money(total - pago)}</div></div>
    <div class="kpi gold"><div class="lbl">Saldo (receitas − despesas)</div><div class="val num">${money(recT - total)}</div></div>
  </div>
  <div class="cols">
    <div class="card"><h3>Gastos por categoria</h3>
      ${byCat.length ? `<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:center"><div class="chart-box" style="height:240px"><canvas id="chCat"></canvas></div>
      <div class="list">${byCat.slice(0, 8).map(([id, v]) => `<div class="row" style="padding:8px 0"><div class="grow">${catChip(id)}</div><div class="amt num">${money(v)}</div></div>`).join('')}</div></div>` : '<div class="empty">Nenhuma despesa neste mês.</div>'}
    </div>
    <div class="card"><h3>Vencimentos do mês <button class="btn btn-ghost btn-sm" data-nav="apagar">Ver todos</button></h3>
      <div class="list">${bills.length ? bills.slice(0, 8).map(billRowMini).join('') : '<div class="empty">Nada a pagar neste mês.</div>'}</div>
    </div>
  </div>
  <div class="card" style="margin-top:18px"><h3>Últimos 6 meses</h3><div class="chart-box" style="height:260px"><canvas id="chHist"></canvas></div></div>`;
}
function billRowMini(b) {
  const title = b.type === 'fatura' ? `Fatura ${esc(b.card.name)}` : esc(b.tx.desc) + parcChip(b.tx);
  return `<div class="row"><div class="grow"><div class="t">${title}</div><div class="s">Vence ${fmtDate(b.due)}</div></div><div class="amt num">${money(b.total)}</div>${statusChip(b.st)}</div>`;
}
function groupSum(arr, keyFn) {
  const m = new Map(); arr.forEach(t => m.set(keyFn(t), r2((m.get(keyFn(t)) || 0) + t.amount)));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
Chart.defaults.font.family = 'Manrope, system-ui, sans-serif'; Chart.defaults.color = '#5E6F6C';
function afterPainel() {
  const ym = UI.month;
  const desp = S.tx.filter(t => t.kind === 'despesa' && ymOf(t.due) === ym);
  const byCat = groupSum(desp, t => t.cat);
  if (byCat.length && $('#chCat')) charts.push(new Chart($('#chCat'), { type: 'doughnut', data: { labels: byCat.map(([id]) => catById(id).name), datasets: [{ data: byCat.map(x => x[1]), backgroundColor: byCat.map(([id]) => catById(id).color), borderColor: '#FAF5EE', borderWidth: 3 }] }, options: { cutout: '62%', maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${c.label}: ${money(c.raw)}` } } } } }));
  const months = Array.from({ length: 6 }, (_, i) => addMonths(ym, i - 5));
  charts.push(new Chart($('#chHist'), {
    type: 'bar', data: {
      labels: months.map(ymShort), datasets: [
        { label: 'Despesas', data: months.map(m => sum(S.tx.filter(t => t.kind === 'despesa' && ymOf(t.due) === m))), backgroundColor: '#0F3D3A', borderRadius: 6 },
        { label: 'Receitas', data: months.map(m => sum(S.tx.filter(t => t.kind === 'receita' && ymOf(t.due) === m))), backgroundColor: '#F4B13B', borderRadius: 6 }]
    }, options: { maintainAspectRatio: false, scales: { y: { ticks: { callback: v => money(v) } }, x: { grid: { display: false } } }, plugins: { tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${money(c.raw)}` } } } }
  }));
}

/* =========================================================
   CONTAS DO MÊS (a pagar)
   ========================================================= */
/** Saldo inicial do mês: valor informado ou, se não houver, saldo final previsto do mês anterior. */
function monthNet(ym) { return r2(sum(S.tx.filter(t => t.kind === 'receita' && ymOf(t.due) === ym)) - sum(S.tx.filter(t => t.kind === 'despesa' && ymOf(t.due) === ym))); }
function openingFor(ym, depth = 0) {
  S.openings = S.openings || {};
  if (S.openings[ym] !== undefined) return { v: S.openings[ym], src: 'informado' };
  if (depth > 36) return { v: 0, src: 'nenhum' };
  const prev = addMonths(ym, -1), o = openingFor(prev, depth + 1);
  if (o.src === 'nenhum') return o;
  return { v: r2(o.v + monthNet(prev)), src: 'auto' };
}
function openingModal(ym) {
  const o = openingFor(ym);
  const m = openModal(`<h2><span>Saldo inicial · ${ymLabel(ym)}</span><button class="icon-btn" data-close>${ic('x')}</button></h2>
    <p class="hint" style="margin-top:0">Quanto você tem na conta no começo do mês, antes dos vencimentos. Os meses seguintes usam o saldo final previsto deste mês automaticamente.</p>
    <div class="field"><label>Saldo inicial (R$)</label><input class="input num" id="opv" inputmode="decimal" value="${o.src === 'nenhum' ? '' : moneyInput(Math.abs(o.v))}" placeholder="0,00"></div>
    <label style="display:flex;gap:10px;align-items:center;margin-top:10px"><input type="checkbox" id="opneg" ${o.v < 0 ? 'checked' : ''} style="width:20px;height:20px"> Saldo negativo (conta no vermelho)</label>
    ${o.src === 'auto' ? `<p class="hint">Hoje está sendo calculado do mês anterior: <b>${money(o.v)}</b>.</p>` : ''}
    <div class="actions">${S.openings?.[ym] !== undefined ? '<button class="btn btn-ghost" data-clear style="margin-right:auto">Usar automático</button>' : ''}<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-save>${ic('check')}Salvar</button></div>`);
  m.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
  m.querySelector('[data-save]').onclick = async () => {
    const v = parseMoney(m.querySelector('#opv').value) * (m.querySelector('#opneg').checked ? -1 : 1);
    S.openings = S.openings || {}; S.openings[ym] = r2(v); await save(); closeModal(); renderView(); toast('Saldo inicial salvo');
  };
  const cl = m.querySelector('[data-clear]'); if (cl) cl.onclick = async () => { delete S.openings[ym]; await save(); closeModal(); renderView(); };
}
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const weekday = d => DIAS[new Date(d + 'T12:00:00').getDay()];
function billRow(b, ym) {
  return b.type === 'fatura' ? `
    <div class="row"><div style="width:12px;height:40px;border-radius:6px;background:${b.card.color || '#0F3D3A'}"></div>
      <div class="grow"><div class="t">Fatura ${esc(b.card.name)}</div><div class="s">${b.items.length} lançamento(s)${b.paid && /^\d{4}-/.test(S.invoices[invKey(b.card.id, ym)]) ? ' · paga em ' + fmtDate(S.invoices[invKey(b.card.id, ym)]) : ''}</div></div>
      <div class="amt num">${money(b.total)}</div>${statusChip(b.st)}
      <button class="btn btn-ghost btn-sm" data-act="invoice" data-card="${b.card.id}" data-ym="${ym}">${ic('eye')}Ver</button>
      <button class="btn ${b.paid ? 'btn-ghost' : 'btn-primary'} btn-sm" data-act="payInv" data-card="${b.card.id}" data-ym="${ym}">${b.paid ? 'Desfazer' : ic('check') + 'Paga'}</button></div>` : `
    <div class="row"><div style="width:12px;height:40px;border-radius:6px;background:${catById(b.tx.cat).color}"></div>
      <div class="grow"><div class="t">${esc(b.tx.desc)}${parcChip(b.tx)}</div><div class="s">${METHODS[b.tx.method] || ''} · ${esc(catById(b.tx.cat).name)}${b.tx.paidOn ? ' · pago em ' + fmtDate(b.tx.paidOn) : ''}</div></div>${ccChip(b.tx.cc)}
      <div class="amt num">${money(b.total)}</div>${statusChip(b.st)}
      <button class="icon-btn" data-act="editTx" data-id="${b.tx.id}" aria-label="Editar">${ic('edit')}</button>
      <button class="btn ${b.paid ? 'btn-ghost' : 'btn-primary'} btn-sm" data-act="payTx" data-id="${b.tx.id}">${b.paid ? 'Desfazer' : ic('check') + 'Paga'}</button></div>`;
}
function recRow(t) {
  return `<div class="row"><div style="width:12px;height:40px;border-radius:6px;background:var(--ok)"></div><div class="grow"><div class="t">${esc(t.desc)}</div><div class="s">${esc(catById(t.cat).name)}${t.paidOn ? ' · recebido em ' + fmtDate(t.paidOn) : ''}</div></div>${ccChip(t.cc)}<div class="amt inc num">${money(t.amount)}</div>${statusChip(statusOf(t), 'receita')}
    <button class="icon-btn" data-act="editTx" data-id="${t.id}">${ic('edit')}</button><button class="btn ${t.paid ? 'btn-ghost' : 'btn-primary'} btn-sm" data-act="payTx" data-id="${t.id}">${t.paid ? 'Desfazer' : ic('check') + 'Recebida'}</button></div>`;
}
/** Cabeçalho de um dia: data, dia da semana, total e quanto falta. */
function dayHead(d, total, falta, receita) {
  const hoje = d === todayStr(), venc = d < todayStr() && falta > 0;
  return `<div class="day-head ${hoje ? 'today' : ''}"><div><b>${fmtDate(d).slice(0, 5)}</b> <span class="hint">${weekday(d)}${hoje ? ' · hoje' : ''}</span></div>
    <div class="day-tot"><span class="num">${money(total)}</span>${falta > 0 ? `<span class="chip ${venc ? 'late' : 'pend'}">${receita ? 'falta receber' : 'falta pagar'} ${money(falta)}</span>` : `<span class="chip ok">${receita ? 'recebido' : 'pago'}</span>`}</div></div>`;
}
function vApagar() {
  const ym = UI.month, bills = billsOf(ym);
  const total = sum(bills, b => b.total), pago = sum(bills.filter(b => b.paid), b => b.total), atras = sum(bills.filter(b => b.st === 'atrasado'), b => b.total);
  const rec = S.tx.filter(t => t.kind === 'receita' && ymOf(t.due) === ym).sort((a, b) => a.due.localeCompare(b.due));
  const recT = sum(rec), recOk = sum(rec.filter(t => t.paid));
  const dates = [...new Set([...bills.map(b => b.due), ...rec.map(t => t.due)])].sort();
  const billDates = [...new Set(bills.map(b => b.due))].sort(), recDates = [...new Set(rec.map(t => t.due))].sort();
  const op = openingFor(ym);
  let acc = op.v;
  const flow = dates.map(d => {
    const ent = sum(rec.filter(t => t.due === d)), sai = sum(bills.filter(b => b.due === d), b => b.total);
    acc = r2(acc + ent - sai);
    const pend = sum(bills.filter(b => b.due === d && !b.paid), b => b.total);
    return { d, ent, sai, dia: r2(ent - sai), acc, pend };
  });
  const sg = v => `<b class="num" style="color:${v < 0 ? 'var(--clay)' : v > 0 ? 'var(--ok)' : 'inherit'}">${money(v)}</b>`;
  return `
  <div class="top"><div><h1>Contas do mês</h1><div class="sub">Tudo que vence em ${ymLabel(ym)}</div></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap">${monthNav()}<button class="btn btn-gold" data-act="newTx" data-kind="despesa">${ic('plus')}Nova conta</button></div></div>
  <div class="kpis">
    <div class="kpi forest"><div class="lbl">A pagar no mês</div><div class="val num">${money(total - pago)}</div><div class="hint" style="color:inherit;opacity:.8">de ${money(total)} · pago ${money(pago)}</div></div>
    <div class="kpi clay"><div class="lbl">Em atraso</div><div class="val num">${money(atras)}</div></div>
    <div class="kpi sand"><div class="lbl">A receber no mês</div><div class="val num" style="color:var(--ok)">${money(recT - recOk)}</div><div class="hint">de ${money(recT)} · recebido ${money(recOk)}</div></div>
    <div class="kpi gold"><div class="lbl">Saldo final previsto</div><div class="val num">${money(r2(op.v + recT - total))}</div><div class="hint" style="color:inherit;opacity:.8">inicial ${money(op.v)} + receitas − despesas</div></div>
  </div>
  <div class="card"><h3>Saldo por vencimento <button class="btn btn-ghost btn-sm" data-act="opening" data-ym="${ym}">${ic('edit')}Saldo inicial</button></h3>
  ${flow.length || op.src !== 'nenhum' ? `<div class="tbl-wrap" style="box-shadow:none"><table class="tbl" style="min-width:560px"><thead><tr><th>Data</th><th class="r">Recebimentos</th><th class="r">Pagamentos</th><th class="r">Saldo do dia</th><th class="r">Saldo acumulado</th></tr></thead><tbody>
    <tr class="tr-open"><td><b>Saldo inicial</b> <span class="hint">${op.src === 'informado' ? 'informado' : op.src === 'auto' ? 'do mês anterior' : 'toque em “Saldo inicial” para informar'}</span></td><td></td><td></td><td></td><td class="r">${sg(op.v)}</td></tr>
    ${flow.map(f => `<tr class="${f.d === todayStr() ? 'tr-today' : ''}"><td><b>${fmtDate(f.d).slice(0, 5)}</b> <span class="hint">${weekday(f.d).slice(0, 3)}</span>${f.pend > 0 ? ` <span class="chip ${f.d < todayStr() ? 'late' : 'pend'}" style="font-size:11px">${f.d < todayStr() ? 'atrasado' : 'a pagar'}</span>` : ''}</td>
      <td class="r num" style="color:var(--ok)">${f.ent ? money(f.ent) : '—'}</td><td class="r num">${f.sai ? money(f.sai) : '—'}</td><td class="r">${sg(f.dia)}</td><td class="r">${sg(f.acc)}</td></tr>`).join('')}
    </tbody><tfoot><tr><td>Total do mês</td><td class="r num">${money(recT)}</td><td class="r num">${money(total)}</td><td></td><td class="r">${sg(r2(op.v + recT - total))}</td></tr></tfoot></table></div>` : '<div class="empty">Nada vence neste mês.</div>'}
  </div>
  <div class="card" style="margin-top:18px"><h3>Despesas por vencimento</h3>
  ${billDates.length ? billDates.map(d => { const bs = bills.filter(b => b.due === d); return `<div class="day">${dayHead(d, sum(bs, b => b.total), sum(bs.filter(b => !b.paid), b => b.total))}<div class="list">${bs.map(b => billRow(b, ym)).join('')}</div></div>`; }).join('') : '<div class="empty">Nenhuma conta neste mês.</div>'}
  </div>
  <div class="card" style="margin-top:18px"><h3>Recebimentos por data <button class="btn btn-ghost btn-sm" data-act="newTx" data-kind="receita">${ic('plus')}Nova receita</button></h3>
  ${recDates.length ? recDates.map(d => { const rs = rec.filter(t => t.due === d); return `<div class="day">${dayHead(d, sum(rs), sum(rs.filter(t => !t.paid)), true)}<div class="list">${rs.map(recRow).join('')}</div></div>`; }).join('') : '<div class="empty">Nenhuma receita lançada.</div>'}
  </div>
  <div class="card" style="margin-top:18px"><h3>Por centro de custo <span class="hint" style="font-weight:600">quem gastou × quem depositou</span></h3>
    ${ccSummaryTable(ccSummary(S.tx.filter(t => t.kind === 'despesa' && ymOf(t.due) === ym), rec))}</div>`;
}

function invoiceModal(cardId, ym) {
  const c = cardById(cardId); if (!c) return;
  const its = S.tx.filter(t => t.card === cardId && t.method === 'cartao' && ymOf(t.due) === ym).sort((a, b) => a.date.localeCompare(b.date));
  const paid = !!S.invoices[invKey(cardId, ym)];
  const holders = [...new Set(its.map(t => t.holder))];
  const m = openModal(`<h2><span>Fatura ${esc(c.name)}</span><button class="icon-btn" data-close>${ic('x')}</button></h2>
    <div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:14px">
      <div class="month-nav"><button class="icon-btn" data-im="-1">${ic('l')}</button><div class="lbl">${ymLabel(ym)}</div><button class="icon-btn" data-im="1">${ic('r')}</button></div>
      <div><span class="hint">Total</span> <b class="num" style="font-size:22px">${money(sum(its))}</b> ${its.length ? statusChip(paid ? 'pago' : (its[0].due < todayStr() ? 'atrasado' : 'pendente')) : ''}</div>
    </div>
    ${its.length ? holders.map(h => { const hi = its.filter(t => t.holder === h); return `
      <h3 style="margin:16px 0 6px;color:var(--forest);font-size:15px;display:flex;justify-content:space-between"><span>${esc(holderName(c, h) || 'Sem portador')}</span><span class="num">${money(sum(hi))}</span></h3>
      <div class="list">${hi.map(t => `<div class="row" style="padding:9px 0"><div class="grow"><div class="t">${esc(t.desc)}${parcChip(t)}</div><div class="s">${fmtDate(t.date)} · ${esc(catById(t.cat).name)}</div></div>${ccChip(t.cc)}<div class="amt num">${money(t.amount)}</div><button class="icon-btn" data-edit="${t.id}">${ic('edit')}</button></div>`).join('')}</div>`; }).join('')
      : '<div class="empty">Sem lançamentos nesta fatura.</div>'}
    ${its.length ? `<h3 style="margin:22px 0 8px;color:var(--forest);font-size:16px">Resumo por centro de custo</h3><div class="list">${groupSum(its, t => t.cc).map(([id, v]) => `<div class="row" style="padding:8px 0"><div class="grow">${ccChip(id)} <span class="hint">${its.filter(t => t.cc === id).length} lançamento(s)</span></div><div class="amt num">${money(v)}</div></div>`).join('')}</div>` : ''}
    <div class="actions">${its.length ? `<button class="btn ${paid ? 'btn-ghost' : 'btn-primary'}" data-pay>${paid ? 'Marcar como não paga' : ic('check') + 'Marcar fatura como paga'}</button>` : ''}</div>`, true);
  m.querySelector('[data-close]').onclick = closeModal;
  m.querySelectorAll('[data-im]').forEach(b => b.onclick = () => invoiceModal(cardId, addMonths(ym, +b.dataset.im)));
  m.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => txModal(S.tx.find(t => t.id === b.dataset.edit)));
  const pb = m.querySelector('[data-pay]'); if (pb) pb.onclick = async () => { togglePaidInvoice(cardId, ym); await save(); invoiceModal(cardId, ym); renderView(); };
}
function togglePaidInvoice(cardId, ym) { const k = invKey(cardId, ym); if (S.invoices[k]) delete S.invoices[k]; else S.invoices[k] = todayStr(); }

/* =========================================================
   LANÇAMENTOS (lista + filtros)
   ========================================================= */
function vLanc() {
  const f = UI.f, selCard = cardById(f.card);
  return `
  <div class="top"><div><h1>Lançamentos</h1><div class="sub">Filtre por mês, data, categoria, cartão e parcela</div></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-ghost" data-act="newTx" data-kind="receita">${ic('plus')}Receita</button><button class="btn btn-gold" data-act="newTx" data-kind="despesa">${ic('plus')}Despesa</button></div></div>
  <div class="card" style="margin-bottom:16px">
    <div class="filters-bar">
      <div class="seg">${[['mes', 'Mês de vencimento'], ['compra', 'Data da compra'], ['venc', 'Data de vencimento']].map(([k, l]) => `<button data-fmode="${k}" class="${f.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <button class="btn btn-ghost btn-sm" data-act="clearF">Limpar filtros</button>
    </div>
    <div class="filters">
      ${f.mode === 'mes' ? `<div class="field"><label>Mês</label><input class="input" type="month" data-f="month" value="${f.month}"></div>` :
      `<div class="field"><label>De</label><input class="input" type="date" data-f="from" value="${f.from}"></div><div class="field"><label>Até</label><input class="input" type="date" data-f="to" value="${f.to}"></div>`}
      <div class="field"><label>Tipo</label><select class="input" data-f="kind"><option value="">Todos</option><option value="despesa" ${f.kind === 'despesa' ? 'selected' : ''}>Despesas</option><option value="receita" ${f.kind === 'receita' ? 'selected' : ''}>Receitas</option></select></div>
      <div class="field"><label>Categoria</label><select class="input" data-f="cat"><option value="">Todas</option>${catOptions(f.cat)}</select></div>
      <div class="field"><label>Centro de custo</label><select class="input" data-f="cc"><option value="">Todos</option>${ccOptions(f.cc)}</select></div>
      <div class="field"><label>Forma de pagamento</label><select class="input" data-f="method"><option value="">Todas</option>${Object.entries(METHODS).map(([k, l]) => `<option value="${k}" ${f.method === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Cartão</label><select class="input" data-f="card"><option value="">Todos</option>${cardOptions(f.card)}</select></div>
      <div class="field"><label>Portador</label><select class="input" data-f="holder" ${selCard ? '' : 'disabled'}><option value="">${selCard ? 'Todos' : 'Escolha um cartão'}</option>${holderOptions(selCard, f.holder)}</select></div>
      <div class="field"><label>Parcela</label><select class="input" data-f="parc">${[['', 'Todas'], ['vista', 'À vista'], ['parc', 'Parceladas'], ['primeira', 'Primeira parcela'], ['ultima', 'Última parcela']].map(([k, l]) => `<option value="${k}" ${f.parc === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Situação</label><select class="input" data-f="status">${[['', 'Todas'], ['pendente', 'A pagar'], ['atrasado', 'Atrasado'], ['pago', 'Pago']].map(([k, l]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Buscar descrição</label><input class="input" type="search" data-fq value="${esc(f.q)}" placeholder="Ex.: mercado, posto…"></div>
    </div>
  </div>
  <div id="txTable"></div>`;
}
function filteredTx() {
  const f = UI.f, q = norm(f.q);
  return S.tx.filter(t => {
    if (f.mode === 'mes' && ymOf(t.due) !== f.month) return false;
    if (f.mode === 'compra' && ((f.from && t.date < f.from) || (f.to && t.date > f.to))) return false;
    if (f.mode === 'venc' && ((f.from && t.due < f.from) || (f.to && t.due > f.to))) return false;
    if (f.kind && t.kind !== f.kind) return false;
    if (f.cat && t.cat !== f.cat) return false;
    if (f.cc && t.cc !== f.cc) return false;
    if (f.method && t.method !== f.method) return false;
    if (f.card && t.card !== f.card) return false;
    if (f.holder && t.holder !== f.holder) return false;
    if (f.status && statusOf(t) !== f.status) return false;
    if (f.parc === 'vista' && t.insts > 1) return false;
    if (f.parc === 'parc' && !(t.insts > 1)) return false;
    if (f.parc === 'primeira' && !(t.insts > 1 && t.inst === 1)) return false;
    if (f.parc === 'ultima' && !(t.insts > 1 && t.inst === t.insts)) return false;
    if (q && !norm(t.desc).includes(q)) return false;
    return true;
  }).sort((a, b) => a.due.localeCompare(b.due) || a.date.localeCompare(b.date));
}
function renderTxTable() {
  const list = filteredTx(), el = $('#txTable'); if (!el) return;
  const desp = sum(list.filter(t => t.kind === 'despesa')), rec = sum(list.filter(t => t.kind === 'receita'));
  el.innerHTML = `
  <div class="card" style="margin-bottom:14px"><h3>Resumo por centro de custo <span class="hint" style="font-weight:600">dos lançamentos filtrados</span></h3>${ccSummaryTable(ccSummary(list.filter(t => t.kind === 'despesa'), list.filter(t => t.kind === 'receita')))}</div>
  <div class="filters-bar"><div class="hint"><b>${list.length}</b> lançamento(s) · Despesas <b class="num">${money(desp)}</b>${rec ? ` · Receitas <b class="num">${money(rec)}</b>` : ''}</div>
    <div style="display:flex;gap:8px"><button class="btn btn-ghost btn-sm" data-act="expTx" data-fmt="xlsx">${ic('dl')}Excel</button><button class="btn btn-ghost btn-sm" data-act="expTx" data-fmt="pdf">${ic('dl')}PDF</button></div></div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Vencimento</th><th>Compra</th><th>Descrição</th><th>Categoria</th><th>Centro de custo</th><th>Pagamento</th><th>Situação</th><th class="r">Valor</th><th></th></tr></thead><tbody>
  ${list.length ? list.map(t => `<tr><td class="num">${fmtDate(t.due)}</td><td class="num">${fmtDate(t.date)}</td><td><b>${esc(t.desc)}</b>${parcChip(t)}</td><td>${catChip(t.cat)}</td><td>${ccChip(t.cc)}</td><td>${methodLabel(t)}</td><td>${statusChip(statusOf(t), t.kind)}</td>
    <td class="r num"><b class="${t.kind === 'receita' ? 'amt inc' : ''}">${money(t.amount)}</b></td><td><button class="icon-btn" data-act="editTx" data-id="${t.id}" aria-label="Editar">${ic('edit')}</button></td></tr>`).join('')
    : '<tr><td colspan="9" class="empty">Nenhum lançamento encontrado com esses filtros.</td></tr>'}
  </tbody>${list.length ? `<tfoot><tr><td colspan="7">Total (despesas − receitas)</td><td class="r num">${money(desp - rec)}</td><td></td></tr></tfoot>` : ''}</table></div>`;
}

/* ---------- modal de lançamento ---------- */
function txModal(t, kind = 'despesa') {
  const isNew = !t;
  const d = t || { kind, desc: '', amount: 0, date: todayStr(), due: todayStr(), cat: '', method: kind === 'receita' ? 'transferencia' : (S.cards.length ? 'cartao' : 'pix'), card: S.cards[0]?.id || '', holder: S.cards[0]?.holders?.[0]?.id || '', inst: 1, insts: 1, paid: false, notes: '' };
  const m = openModal(`
    <h2><span>${isNew ? (d.kind === 'receita' ? 'Nova receita' : 'Nova despesa') : 'Editar lançamento'}</span><button class="icon-btn" data-close>${ic('x')}</button></h2>
    <form id="txf" class="grid g2">
      ${isNew ? `<div class="span2"><div class="seg">${['despesa', 'receita'].map(k => `<button type="button" data-kind="${k}" class="${d.kind === k ? 'on' : ''}">${k === 'despesa' ? 'Despesa' : 'Receita'}</button>`).join('')}</div></div>` : ''}
      <div class="field span2"><label>Descrição</label><input class="input" name="desc" required value="${esc(d.desc)}" placeholder="Ex.: Supermercado"></div>
      <div class="field"><label>Valor (R$)</label><input class="input num" name="amount" inputmode="decimal" required value="${moneyInput(d.amount)}" placeholder="0,00"></div>
      <div class="field"><label>${d.kind === 'receita' ? 'Data' : 'Data da compra'}</label><input class="input" type="date" name="date" required value="${d.date}"></div>
      <div class="field"><label>Categoria</label><select class="input" name="cat">${d.cat ? '' : '<option value="">Selecione…</option>'}${catOptions(d.cat, d.kind)}</select></div>
      <div class="field"><label>${d.kind === 'receita' ? 'Centro de custo (de quem veio)' : 'Centro de custo (de quem é o gasto)'}</label><select class="input" name="cc">${ccOptions(d.cc)}</select></div>
      <div class="field"><label>${d.kind === 'receita' ? 'Recebido via' : 'Forma de pagamento'}</label><select class="input" name="method">${Object.entries(METHODS).filter(([k]) => d.kind === 'despesa' || k !== 'cartao').map(([k, l]) => `<option value="${k}" ${d.method === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field cc-only"><label>Cartão</label><select class="input" name="card">${S.cards.length ? cardOptions(d.card) : '<option value="">Cadastre um cartão primeiro</option>'}</select></div>
      <div class="field cc-only"><label>Portador</label><select class="input" name="holder">${holderOptions(cardById(d.card), d.holder)}</select></div>
      ${isNew && d.kind === 'despesa' ? `
      <div class="field"><label>Parcelas</label><select class="input" name="insts">${Array.from({ length: 48 }, (_, i) => `<option value="${i + 1}">${i ? (i + 1) + 'x' : 'À vista (1x)'}</option>`).join('')}</select></div>
      <div class="field"><label>O valor informado é</label><select class="input" name="amode"><option value="total">Total da compra</option><option value="parcela">Valor de cada parcela</option></select></div>` :
      (d.insts > 1 ? `<div class="field span2"><span class="chip">Parcela ${d.inst} de ${d.insts}</span> <label style="display:inline-flex;gap:8px;align-items:center;margin-left:10px;text-transform:none;letter-spacing:0;font-size:14px"><input type="checkbox" name="allp" checked> Aplicar descrição, categoria, centro de custo e portador a todas as parcelas</label></div>` : '')}
      <div class="field nocc"><label>Vencimento${isNew ? ' (1ª parcela)' : ''}</label><input class="input" type="date" name="due" value="${d.due}"></div>
      <div class="field cc-only"><label>Vencimento da fatura</label><input class="input" type="date" name="ccdue" value="${d.due}" ${isNew ? 'readonly' : ''}><div class="hint" id="dueHint"></div></div>
      <div class="field nocc" style="display:flex;align-items:flex-end"><label style="display:flex;gap:10px;align-items:center;text-transform:none;font-size:16px;letter-spacing:0;color:var(--ink)"><input type="checkbox" name="paid" ${d.paid ? 'checked' : ''} style="width:22px;height:22px"> ${d.kind === 'receita' ? 'Já recebido' : 'Já pago'}</label></div>
      <div class="field span2"><label>Observações</label><input class="input" name="notes" value="${esc(d.notes)}"></div>
    </form>
    <div class="actions">
      ${!isNew ? `<button class="btn btn-ghost" data-del style="margin-right:auto;color:var(--clay)">${ic('trash')}Excluir</button>` : ''}
      <button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-save>${ic('check')}Salvar</button>
    </div>`);
  const F = m.querySelector('#txf'), el = n => F.elements[n];
  const sync = () => {
    const cc = el('method').value === 'cartao';
    m.querySelectorAll('.cc-only').forEach(x => x.classList.toggle('hidden', !cc));
    m.querySelectorAll('.nocc').forEach(x => x.classList.toggle('hidden', cc));
    const card = cardById(el('card').value);
    if (cc && card && isNew) { el('ccdue').value = invoiceDue(card, el('date').value || todayStr()); $('#dueHint').textContent = `Fatura de ${ymLabel(ymOf(el('ccdue').value))}`; }
  };
  el('method').onchange = sync; el('date').onchange = () => { if (isNew && el('method').value !== 'cartao') el('due').value = el('date').value; sync(); };
  // lançamento novo no cartão: o centro de custo acompanha o padrão do portador escolhido
  const holderDefault = () => { if (!isNew || d.kind !== 'despesa') return; el('cc').value = holderCc(cardById(el('card').value)?.holders?.find(h => h.id === el('holder').value)) || S.costCenters[0].id; };
  el('card').onchange = () => { el('holder').innerHTML = holderOptions(cardById(el('card').value)); holderDefault(); sync(); };
  el('holder').onchange = holderDefault;
  holderDefault(); sync();
  m.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
  m.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => txModal(null, b.dataset.kind));
  m.querySelector('[data-save]').onclick = async () => {
    const desc = el('desc').value.trim(), amount = parseMoney(el('amount').value), date = el('date').value;
    if (!desc) return toast('Informe a descrição'); if (!(amount > 0)) return toast('Informe um valor válido'); if (!date) return toast('Informe a data'); if (!el('cat').value) return toast('Escolha a categoria');
    const method = el('method').value, cc = method === 'cartao';
    if (cc && !cardById(el('card').value)) return toast('Cadastre um cartão em "Cartões" antes');
    const base = { kind: d.kind, desc, date, cat: el('cat').value, cc: el('cc').value, method, card: cc ? el('card').value : '', holder: cc ? el('holder').value : '', notes: el('notes').value.trim() };
    if (isNew) {
      const N = +(el('insts')?.value || 1), mode = el('amode')?.value || 'total';
      const each = mode === 'parcela' ? amount : Math.floor(amount / N * 100) / 100;
      const first = mode === 'parcela' ? amount : r2(amount - each * (N - 1));
      const firstDue = cc ? invoiceDue(cardById(base.card), date) : (el('due').value || date);
      const group = N > 1 ? uid() : '';
      for (let i = 0; i < N; i++) {
        const due = dayIn(addMonths(ymOf(firstDue), i), +firstDue.slice(8));
        S.tx.push({ ...base, id: uid(), amount: i ? each : first, due, inst: i + 1, insts: N, group, paid: !cc && i === 0 && el('paid').checked, src: 'manual' });
      }
      toast(N > 1 ? `${N} parcelas lançadas` : 'Lançamento salvo');
    } else {
      Object.assign(t, base, { amount, due: cc ? (el('ccdue').value || t.due) : el('due').value || date, paid: !cc && el('paid').checked });
      if (t.group && el('allp')?.checked) S.tx.filter(x => x.group === t.group && x !== t).forEach(x => Object.assign(x, { desc, cat: base.cat, cc: base.cc, holder: base.holder, notes: base.notes }));
      toast('Lançamento atualizado');
    }
    await save(); closeModal(); renderView();
  };
  const del = m.querySelector('[data-del]');
  if (del) del.onclick = async () => {
    let ids = [t.id];
    if (t.group) {
      const mm = openModal(`<h2>Excluir parcelado</h2><p>“${esc(t.desc)}” tem ${t.insts} parcelas.</p><div class="actions"><button class="btn btn-ghost" data-x="0">Cancelar</button><button class="btn btn-ghost" data-x="1">Só esta parcela</button><button class="btn btn-clay" data-x="2">Todas as parcelas</button></div>`);
      const choice = await new Promise(res => mm.querySelectorAll('[data-x]').forEach(b => b.onclick = () => res(+b.dataset.x)));
      if (!choice) return closeModal();
      if (choice === 2) ids = S.tx.filter(x => x.group === t.group).map(x => x.id);
    } else if (!await confirmBox(`Excluir “${esc(t.desc)}”?`, 'Excluir')) return;
    S.tx = S.tx.filter(x => !ids.includes(x.id));
    await save(); closeModal(); renderView(); toast('Excluído');
  };
}

/* =========================================================
   CARTÕES
   ========================================================= */
function vCartoes() {
  return `
  <div class="top"><div><h1>Cartões</h1><div class="sub">Cartões, adicionais e faturas</div></div>
    <button class="btn btn-gold" data-act="newCard">${ic('plus')}Novo cartão</button></div>
  ${S.cards.length ? `<div class="cc-grid">${S.cards.map(c => {
    const ym = currentInvoiceYm(c);
    const cur = sum(S.tx.filter(t => t.card === c.id && t.method === 'cartao' && ymOf(t.due) === ym));
    const used = sum(S.tx.filter(t => t.card === c.id && t.method === 'cartao' && !isPaid(t)));
    const pct = c.limit ? Math.min(100, used / c.limit * 100) : 0;
    return `<div><div class="cc" style="background:${c.color || '#0F3D3A'};${['#F4B13B', '#D9B26F', '#F2E6D6'].includes(c.color) ? 'color:#0F3D3A' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;position:relative;z-index:1"><div><div class="nm">${esc(c.name)}</div><div class="meta">${esc([c.bank, c.brand].filter(Boolean).join(' · '))}${c.last4 ? ` · final ${esc(c.last4)}` : ''}</div></div>
        <div class="acts"><button class="icon-btn" data-act="editCard" data-id="${c.id}" aria-label="Editar">${ic('edit')}</button></div></div>
      <div style="position:relative;z-index:1"><div class="meta">Fatura aberta · ${ymLabel(ym)} · fecha dia ${c.closingDay}</div><div class="tot num">${money(cur)}</div>${closedLine(c, ym)}</div>
    </div>
    <div class="card" style="margin-top:-14px;padding-top:24px;border-radius:0 0 18px 18px">
      ${c.limit ? `<div style="display:flex;justify-content:space-between;font-size:14px;margin-bottom:6px"><span>Limite usado <b class="num">${money(used)}</b></span><span class="hint">de ${money(c.limit)}</span></div><div class="bar"><i style="width:${pct}%;background:${pct > 85 ? 'var(--clay)' : 'var(--forest)'}"></i></div>` : `<div class="hint">Em aberto (todas as faturas): <b class="num">${money(used)}</b></div>`}
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin:12px 0">${(c.holders || []).map(h => `<span class="chip">${esc(h.name)}${h.extra ? ' · adicional' : ''}${h.last4 ? ' · ' + esc(h.last4) : ''}${holderCc(h) ? ' · ' + esc(ccById(holderCc(h)).name) : ''}</span>`).join('')}</div>
      <button class="btn btn-ghost btn-sm" data-act="invoice" data-card="${c.id}" data-ym="${ym}">${ic('eye')}Ver faturas</button>
    </div></div>`;
  }).join('')}</div>` : `<div class="card empty" style="padding:50px">Nenhum cartão cadastrado ainda.<br><br><button class="btn btn-primary" data-act="newCard">${ic('plus')}Cadastrar primeiro cartão</button><p class="hint">Ou importe uma fatura: o cartão é criado automaticamente.</p></div>`}`;
}
function closedLine(c, ym) {
  const prev = addMonths(ym, -1), its = S.tx.filter(t => t.card === c.id && t.method === 'cartao' && ymOf(t.due) === prev);
  if (!its.length) return `<div class="meta">Vence dia ${c.dueDay}</div>`;
  const paid = !!S.invoices[invKey(c.id, prev)];
  return `<div class="meta">Fatura fechada · vence ${fmtDate(its[0].due)} · <b>${money(sum(its))}</b> ${paid ? '✓ paga' : ''}</div>`;
}
function cardModal(c) {
  const isNew = !c;
  const d = c ? JSON.parse(JSON.stringify(c)) : { name: '', bank: '', brand: '', last4: '', closingDay: 1, dueDay: 10, limit: 0, color: PALETTE[S.cards.length % 4], holders: [{ id: uid(), name: '', last4: '', extra: false }] };
  const m = openModal(`
    <h2><span>${isNew ? 'Novo cartão' : 'Editar cartão'}</span><button class="icon-btn" data-close>${ic('x')}</button></h2>
    <form id="cf" class="grid g2">
      <div class="field span2"><label>Nome do cartão</label><input class="input" name="name" value="${esc(d.name)}" placeholder="Ex.: Itaú Platinum" required></div>
      <div class="field"><label>Banco</label><input class="input" name="bank" value="${esc(d.bank)}"></div>
      <div class="field"><label>Bandeira</label><input class="input" name="brand" value="${esc(d.brand)}" placeholder="Visa, Mastercard…"></div>
      <div class="field"><label>Dia do fechamento</label><input class="input" type="number" min="1" max="31" name="closingDay" value="${d.closingDay}"></div>
      <div class="field"><label>Dia do vencimento</label><input class="input" type="number" min="1" max="31" name="dueDay" value="${d.dueDay}"></div>
      <div class="field"><label>Limite (R$)</label><input class="input" inputmode="decimal" name="limit" value="${moneyInput(d.limit)}"></div>
      <div class="field"><label>Cor</label><div class="swatches">${PALETTE.slice(0, 8).map(p => `<button type="button" data-color="${p}" class="${d.color === p ? 'on' : ''}" style="background:${p}"></button>`).join('')}</div></div>
    </form>
    <h3 style="margin:22px 0 6px;color:var(--forest);font-size:16px">Portadores (titular e adicionais)</h3>
    <p class="hint" style="margin:0 0 10px">Escolha o centro de custo padrão de cada portador: as compras dele já entram assim na importação e no lançamento novo. Você pode trocar em cada compra.</p>
    <div class="list holders" id="hl"></div>
    <button class="btn btn-ghost btn-sm" data-addh style="margin-top:8px">${ic('plus')}Adicionar adicional</button>
    <div class="actions">${!isNew ? `<button class="btn btn-ghost" data-del style="margin-right:auto;color:var(--clay)">${ic('trash')}Excluir cartão</button>` : ''}<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-save>${ic('check')}Salvar</button></div>`);
  const drawH = () => {
    m.querySelector('#hl').innerHTML = d.holders.map((h, i) => `<div class="row" style="flex-wrap:wrap"><input class="input" data-hn="${i}" value="${esc(h.name)}" placeholder="${h.extra ? 'Nome do adicional' : 'Nome do titular'}" style="flex:2;min-width:140px"><input class="input" data-hl="${i}" value="${esc(h.last4 || '')}" placeholder="Final" maxlength="4" inputmode="numeric" style="flex:1;max-width:110px"><select class="input" data-hcc="${i}" title="Centro de custo padrão" style="flex:1;min-width:140px"><option value="">Sem padrão</option>${S.costCenters.map(c => `<option value="${c.id}" ${h.cc === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><span class="chip">${h.extra ? 'Adicional' : 'Titular'}</span>${h.extra ? `<button class="icon-btn" data-rmh="${i}">${ic('trash')}</button>` : '<span style="width:40px"></span>'}</div>`).join('');
    m.querySelectorAll('[data-hcc]').forEach(x => x.onchange = () => { d.holders[x.dataset.hcc].cc = x.value || undefined; });
    m.querySelectorAll('[data-hn]').forEach(x => x.oninput = () => d.holders[x.dataset.hn].name = x.value);
    m.querySelectorAll('[data-hl]').forEach(x => x.oninput = () => d.holders[x.dataset.hl].last4 = x.value.trim());
    m.querySelectorAll('[data-rmh]').forEach(x => x.onclick = async () => {
      const h = d.holders[x.dataset.rmh];
      if (!isNew && S.tx.some(t => t.card === c.id && t.holder === h.id)) return toast('Este adicional tem lançamentos; mude-os de portador antes.');
      d.holders.splice(+x.dataset.rmh, 1); drawH();
    });
  };
  drawH();
  m.querySelector('[data-addh]').onclick = () => { d.holders.push({ id: uid(), name: '', last4: '', extra: true }); drawH(); };
  m.querySelectorAll('[data-color]').forEach(b => b.onclick = () => { d.color = b.dataset.color; m.querySelectorAll('[data-color]').forEach(x => x.classList.toggle('on', x === b)); });
  m.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
  m.querySelector('[data-save]').onclick = async () => {
    const F = m.querySelector('#cf').elements;
    const name = F.name.value.trim(); if (!name) return toast('Informe o nome do cartão');
    const cd = +F.closingDay.value, dd = +F.dueDay.value; if (!(cd >= 1 && cd <= 31 && dd >= 1 && dd <= 31)) return toast('Dias de fechamento/vencimento inválidos');
    d.holders = d.holders.filter(h => h.name.trim() || !h.extra); if (!d.holders[0].name.trim()) d.holders[0].name = 'Titular';
    Object.assign(d, { name, bank: F.bank.value.trim(), brand: F.brand.value.trim(), closingDay: cd, dueDay: dd, limit: parseMoney(F.limit.value), last4: d.holders[0].last4 || '' });
    if (isNew) { d.id = uid(); S.cards.push(d); } else Object.assign(c, d);
    await save(); closeModal(); renderView(); toast('Cartão salvo');
  };
  const del = m.querySelector('[data-del]');
  if (del) del.onclick = async () => {
    const n = S.tx.filter(t => t.card === c.id).length;
    if (!await confirmBox(`Excluir o cartão “${esc(c.name)}”${n ? ` e seus <b>${n} lançamento(s)</b>` : ''}? Isso não pode ser desfeito.`, 'Excluir')) return;
    S.tx = S.tx.filter(t => t.card !== c.id); S.cards = S.cards.filter(x => x.id !== c.id);
    Object.keys(S.invoices).forEach(k => k.startsWith(c.id + '|') && delete S.invoices[k]);
    await save(); renderView(); toast('Cartão excluído');
  };
}

/* =========================================================
   IMPORTAR FATURA
   ========================================================= */
function vImportar() {
  const imp = UI.imp;
  return `
  <div class="top"><div><h1>Importar fatura ou extrato</h1><div class="sub">PDF da fatura ou do extrato, dados do Claude ou planilha (.csv)</div></div></div>
  ${!imp ? `
  <div class="cols">
    <label class="drop" id="drop"><input type="file" id="impFile" accept=".json,.csv,.txt,.pdf,application/json,text/csv,application/pdf" hidden>
      <div style="color:var(--forest);margin-bottom:10px"><svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${IC.up}</svg></div>
      <h3 style="color:var(--forest);font-size:20px;justify-content:center">Toque para escolher o PDF</h3>
      <p class="hint">Fatura do cartão ou extrato da conta, do jeito que o banco envia. O PDF é lido aqui no aparelho e não é enviado para lugar nenhum. Você confere tudo antes de confirmar.</p></label>
    <div class="card"><h3>Ou cole os dados da fatura</h3>
      <p class="hint" style="margin-top:0">Copie o texto que o Claude te mandou no chat (começa com <b>{</b>) e cole aqui.</p>
      <textarea class="input" id="impText" rows="6" placeholder='{"formato": "minhas-contas/fatura", ...}' style="font-family:monospace;font-size:13px"></textarea>
      <button class="btn btn-primary" data-act="impPaste" style="margin-top:10px">${ic('check')}Ler dados colados</button>
    </div>
    <div class="card"><h3>Como funciona</h3>
      <ol style="margin:0;padding-left:20px;line-height:1.7">
        <li>Escolha o <b>PDF da fatura</b> ou do <b>extrato</b>. O app reconhece datas, valores, parcelas, adicionais e agendamentos.</li>
        <li>As categorias são sugeridas pelo que você já lançou antes (mesma loja, mesma categoria) e pelo tipo de loja.</li>
        <li>Foto, print ou PDF que o app não reconheça: envie para o Claude no chat e cole aqui os dados que ele devolver.</li>
        <li>Importe aqui. O cartão é reconhecido pelo final; se não existir, é criado.</li>
        <li>Parcelas que já existem não são duplicadas: elas são atualizadas.</li>
        <li>No extrato, contas já lançadas recebem baixa, pagamentos de fatura marcam a fatura como paga e nada é duplicado.</li>
      </ol>
      <p class="hint" style="margin-top:14px">Também aceita CSV com as colunas:<br><code>data;descricao;valor;categoria;portador;parcela;parcelas;centro_custo;vencimento</code></p>
      <button class="btn btn-ghost btn-sm" data-act="csvModel">${ic('dl')}Baixar modelo CSV</button>
    </div>
  </div>` : (imp.type === 'extrato' ? extratoPreview() : importPreview())}`;
}
function findCat(name) {
  const n = norm(name); if (!n) return null;
  return S.categories.find(c => norm(c.name) === n) || S.categories.find(c => norm(c.name).includes(n) || n.includes(norm(c.name).split(/[\/ (]/)[0]));
}
const outrosId = () => (S.categories.find(c => norm(c.name) === 'OUTROS') || S.categories[0]).id;

async function handleImportFile(file) {
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') return importPdf(file);
  if (/^image\//.test(file.type) || /\.(jpe?g|png|heic|webp)$/i.test(file.name))
    return openModal(`<h2>Foto não é lida pelo app</h2><p>O app lê PDFs de fatura e extrato. Para foto ou print, envie para o Claude no chat: ele devolve os dados prontos para colar aqui.</p><div class="actions"><button class="btn btn-primary" data-close>Entendi</button></div>`);
  return importText(await file.text(), file.name);
}
/* ---------- PDF lido no próprio aparelho ---------- */
let pdfLib = null;
function loadScript(src) { return new Promise((ok, err) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => err(new Error('não carregou ' + src)); document.head.appendChild(s); }); }
async function getPdfLib() {
  if (!pdfLib) {
    await loadScript('vendor/pdf.min.js'); await loadScript('pdfimport.js?v=16');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; pdfLib = pdfjsLib;
  }
  return pdfLib;
}
function askText(title, msg, type = 'password') {
  return new Promise(res => {
    const m = openModal(`<h2>${title}</h2><p>${msg}</p><div class="field"><input class="input" type="${type}" id="askT" autocomplete="off"></div>
      <div class="actions"><button class="btn btn-ghost" data-x>Cancelar</button><button class="btn btn-primary" data-ok>Abrir</button></div>`);
    const v = () => { const x = m.querySelector('#askT').value; closeModal(); res(x); };
    m.querySelector('[data-x]').onclick = () => { closeModal(); res(null); };
    m.querySelector('[data-ok]').onclick = v; m.querySelector('#askT').onkeydown = e => e.key === 'Enter' && v();
    setTimeout(() => m.querySelector('#askT').focus(), 50);
  });
}
async function importPdf(file) {
  toast('Lendo o PDF…');
  let lib; try { lib = await getPdfLib(); } catch { return toast('Não consegui carregar o leitor de PDF. Confira a internet e tente de novo.'); }
  const data = new Uint8Array(await file.arrayBuffer());
  let pdf, password;
  for (let tries = 0; ; tries++) {
    try { pdf = await lib.getDocument({ data: data.slice(), password, isEvalSupported: false }).promise; break; }
    catch (e) {
      if (e.name !== 'PasswordException' || tries > 3) return toast('Não consegui abrir o PDF: ' + e.message);
      password = await askText('PDF com senha', tries ? 'Senha incorreta. Tente de novo.' : 'Este PDF tem senha (muitos bancos usam parte do CPF). Digite para abrir. Ela não fica salva.');
      if (password === null) return;
    }
  }
  const rows = await PDFIMP.extractRows(pdf);
  const doc = rows.length > 3 ? PDFIMP.toDoc(rows) : null;
  if (!doc || !doc.lancamentos.length)
    return openModal(`<h2>Não encontrei lançamentos</h2><p>${rows.length > 3 ? 'Não reconheci o formato deste PDF.' : 'Este PDF parece ser uma imagem (digitalizado), sem texto.'} Envie para o Claude no chat: ele devolve os dados prontos para colar aqui.</p><div class="actions"><button class="btn btn-primary" data-close>Entendi</button></div>`);
  learnFromHistory(doc);
  return importDoc(doc, file.name);
}
/** Usa o que você já fez antes: mesma descrição recebe a mesma categoria e o mesmo centro de custo. */
function learnFromHistory(doc) {
  const byKey = new Map(), byPre = new Map();
  [...S.tx].sort((a, b) => (a.date < b.date ? -1 : 1)).forEach(t => { const k = keyDesc(t.desc); if (!k) return; byKey.set(t.kind + k, t); if (k.length >= 10) byPre.set(t.kind + k.slice(0, 10), t); });
  for (const x of doc.lancamentos) {
    const v = parseMoney(x.valor), kind = x.tipo === 'receita' || (doc.formato === 'minhas-contas/extrato' && !x.tipo && v > 0) ? 'receita' : 'despesa';
    if (x.tipo && !['despesa', 'receita'].includes(x.tipo)) continue;
    const k = keyDesc(x.descricao), t = byKey.get(kind + k) || (k.length >= 10 && byPre.get(kind + k.slice(0, 10)));
    if (!t) continue;
    const cat = S.categories.find(c => c.id === t.cat), cc = S.costCenters.find(c => c.id === t.cc);
    if (cat) x.categoria = cat.name; if (cc) { x.centro_custo = cc.name; x.cc_hist = true; }
    if (t.notes && !x.obs) x.obs = t.notes;
  }
  // nome escrito no PDF ao lado da compra (ex.: "ALINE", "IRMÃ", "MÃE"): vale mais que o histórico
  for (const x of doc.lancamentos) {
    if (!x.anotacao) continue;
    const cc = S.costCenters.find(c => norm(c.name) === norm(x.anotacao)) || (x.anotacao_titular ? (S.costCenters.find(c => norm(c.name) === 'EU') || S.costCenters[0]) : null);
    if (cc) { x.centro_custo = cc.name; delete x.cc_hist; }
  }
  if (doc.formato === 'minhas-contas/extrato') for (const x of doc.lancamentos) {
    if (x.tipo !== 'fatura' || x.cartao_final) continue;
    const v = Math.abs(parseMoney(x.valor)), ym = ymOf(x.data);
    const c = S.cards.find(c => [ym, addMonths(ym, 1), addMonths(ym, -1)].some(m => Math.abs(sum(S.tx.filter(t => t.card === c.id && t.method === 'cartao' && ymOf(t.due) === m)) - v) < 0.01))
      || S.cards.find(c => norm(x.descricao).includes(norm(c.bank || '~')) || norm(x.descricao).includes(norm(c.name.split(' ')[0])));
    if (c) x.cartao_final = c.last4;
  }
}
async function importText(text, name) {
  text = text.replace(/```[a-z]*/gi, '').replace(/[\u201C\u201D]/g, '"').trim();
  let doc;
  try {
    if (/^\s*[\[{]/.test(text)) doc = JSON.parse(text);
    else doc = parseCsv(text);
  } catch (e) { return toast('Não consegui ler o arquivo: ' + e.message); }
  return importDoc(doc, name);
}
function importDoc(doc, name) {
  const file = { name };
  if (doc.formato === 'minhas-contas/extrato') return loadExtrato(doc, file.name);
  const items = (doc.lancamentos || doc.items || []).map((x, i) => {
    const date = parseDate(x.data || x.date), insts = Math.max(1, +(x.parcelas || x.totalParcelas || 1)), inst = Math.max(1, +(x.parcela || 1));
    const cat = findCat(x.categoria);
    const ccName = x.centro_custo ?? x.centroCusto ?? x.centro ?? '';
    return { i, on: true, ccName, ccHist: !!x.cc_hist, cc: (findCc(ccName) || S.costCenters[0]).id, date, desc: String(x.descricao || x.desc || '').trim(), amount: parseMoney(x.valor ?? x.amount), cat: cat ? cat.id : outrosId(), catName: x.categoria || '', holderName: x.portador || '', holderLast4: String(x.final || '').trim(), inst, insts, due0: parseDate(x.vencimento || x.due || ''), kind: parseMoney(x.valor ?? x.amount) < 0 ? 'credito' : 'despesa' };
  }).filter(x => x.date && x.desc);
  if (!items.length) return toast('Nenhum lançamento encontrado no arquivo.');
  items.forEach(it => { if (it.ccName && !findCc(it.ccName)) it.cc = findCc(it.ccName, true).id; });
  // parcelas futuras que não vieram no arquivo (ex.: JSON colado): cria as que faltam, com o mesmo valor
  const pk = x => [x.date, keyDesc(x.desc), x.insts].join('|') + '|' + x.inst;
  const have = new Set(items.map(pk));
  for (const x of items.slice()) {
    if (x.kind !== 'despesa' || x.insts <= x.inst) continue;
    for (let k = x.inst + 1; k <= x.insts; k++) {
      const f = { ...x, inst: k, fut: true, due0: x.due0 ? dayIn(addMonths(ymOf(x.due0), k - x.inst), +x.due0.slice(8)) : '' };
      if (!have.has(pk(f))) { have.add(pk(f)); items.push(f); }
    }
  }
  items.forEach((x, i) => { x.i = i; });
  const cc = doc.cartao || {};
  let card = S.cards.find(c => cc.final && (c.last4 === String(cc.final) || c.holders?.some(h => h.last4 === String(cc.final))))
    || S.cards.find(c => cc.nome && norm(c.name) === norm(cc.nome));
  UI.imp = { file: file.name, doc, items, cardId: card ? card.id : (S.cards.length && !cc.nome ? S.cards[0].id : '__new'), invDue: parseDate(doc.fatura?.vencimento || ''), invTotal: doc.fatura?.total, markPaid: false };
  classifyImport(); renderView();
}
function parseCsv(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
  const sep = (lines[0].match(/;/g) || []).length >= (lines[0].match(/,/g) || []).length ? ';' : ',';
  const split = l => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(s => s.trim()); };
  const head = split(lines[0]).map(h => norm(h).toLowerCase());
  return { lancamentos: lines.slice(1).map(l => { const v = split(l), o = {}; head.forEach((h, i) => o[h] = v[i]); return o; }) };
}
/* ---------- extrato bancário ---------- */
const daysBetween = (a, b) => Math.round((new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 864e5);
const TIPO_EXT = { despesa: 'Despesa', receita: 'Receita', fatura: 'Pagamento de fatura', ignorar: 'Ignorar' };
function loadExtrato(doc, name) {
  const items = (doc.lancamentos || []).map((x, i) => {
    const v = parseMoney(x.valor), cat = findCat(x.categoria), ccName = x.centro_custo ?? '';
    let kind = x.tipo || (v < 0 ? 'despesa' : 'receita');
    if (!TIPO_EXT[kind]) kind = v < 0 ? 'despesa' : 'receita';
    const catOk = cat && (cat.kind || 'despesa') === (kind === 'receita' ? 'receita' : 'despesa');
    return { i, on: true, date: parseDate(x.data), desc: String(x.descricao || '').trim(), amount: Math.abs(v), kind,
      cat: catOk ? cat.id : (S.categories.find(c => (c.kind || 'despesa') === (kind === 'receita' ? 'receita' : 'despesa') && /OUTROS|EXTRA/.test(norm(c.name))) || S.categories.find(c => (c.kind || 'despesa') === (kind === 'receita' ? 'receita' : 'despesa')) || {}).id,
      cc: ((ccName && findCc(ccName, true)) || S.costCenters[0]).id, method: METHODS[x.forma] && x.forma !== 'cartao' ? x.forma : (kind === 'receita' ? 'transferencia' : 'pix'),
      cardFinal: String(x.cartao_final || '').trim(), invDue: parseDate(x.fatura_vencimento || ''), future: !!x.agendado || x.situacao === 'agendado', note: x.obs || '' };
  }).filter(x => x.date && x.desc && x.amount);
  if (!items.length) return toast('Nenhum lançamento encontrado no extrato.');
  const ini = doc.saldo_inicial, de = parseDate(doc.periodo?.de || '') || items[0].date;
  UI.imp = { type: 'extrato', file: name, doc, items, opening: ini !== undefined && ini !== null ? parseMoney(ini) : null, openYm: ymOf(de), useOpening: ini !== undefined && ini !== null && de.slice(8) === '01' };
  classifyExtrato(); renderView();
}
function classifyExtrato() {
  const used = new Set();
  for (const it of UI.imp.items) {
    it.match = null; it.card = null; it.invYm = null;
    if (it.kind === 'ignorar') { it.act = 'ignorar'; it.on = false; continue; }
    if (it.kind === 'fatura' && it.future) { it.act = 'agendfat'; it.on = false; continue; }
    if (it.kind === 'fatura') {
      const c = S.cards.find(c => it.cardFinal && (c.last4 === it.cardFinal || c.holders?.some(h => h.last4 === it.cardFinal))) || (S.cards.length === 1 ? S.cards[0] : null);
      if (!c) { it.act = 'semcartao'; it.on = false; continue; }
      it.card = c.id;
      it.invYm = it.invDue ? ymOf(it.invDue) : [-1, 0, 1].map(k => addMonths(ymOf(it.date), k)).find(m => Math.abs(daysBetween(dayIn(m, c.dueDay), it.date)) <= 12) || ymOf(invoiceDue(c, it.date));
      it.invTotal = sum(S.tx.filter(t => t.card === c.id && t.method === 'cartao' && ymOf(t.due) === it.invYm));
      it.act = S.invoices[invKey(c.id, it.invYm)] ? 'igual' : 'fatura'; it.on = it.act === 'fatura'; continue;
    }
    const dup = S.tx.find(t => (t.src === 'extrato' && t.date === it.date && keyDesc(t.desc) === keyDesc(it.desc) || t.paidOn === it.date && t.kind === it.kind && !isCardTx(t)) && Math.abs(t.amount - it.amount) < 0.005);
    if (dup) { it.act = 'igual'; it.on = false; continue; }
    const ex = S.tx.filter(t => !used.has(t.id) && t.kind === it.kind && !isCardTx(t) && !t.paid && Math.abs(t.amount - it.amount) < 0.005 && Math.abs(daysBetween(t.due, it.date)) <= 7)
      .sort((a, b) => Math.abs(daysBetween(a.due, it.date)) - Math.abs(daysBetween(b.due, it.date)))[0];
    if (ex && it.future) { used.add(ex.id); it.act = 'jalancada'; it.on = false; }
    else if (ex) { used.add(ex.id); it.match = ex.id; it.act = 'baixa'; } else it.act = it.future ? 'agendado' : 'novo';
  }
}
function extratoPreview() {
  const imp = UI.imp, sel = imp.items.filter(x => x.on);
  const n = k => imp.items.filter(x => x.act === k).length;
  const ACT = { novo: ['ok', it => it.kind === 'receita' ? 'Nova (recebida)' : 'Nova (paga)'], baixa: ['pend', it => `Dar baixa: ${esc(S.tx.find(t => t.id === it.match)?.desc || '')}`],
    fatura: ['ok', it => `Pagar fatura ${esc(cardById(it.card)?.name || '')} ${ymShort(it.invYm)}`], igual: ['', () => 'Já importado'], agendado: ['pend', it => it.kind === 'receita' ? 'Nova (a receber)' : 'Nova (a pagar)'], jalancada: ['', () => 'Agendada · já lançada'], agendfat: ['', () => 'Débito agendado da fatura (já está no app)'], ignorar: ['', () => 'Ignorado'], semcartao: ['late', () => 'Cartão não encontrado'] };
  const ent = sum(sel.filter(x => x.kind === 'receita')), sai = sum(sel.filter(x => x.kind !== 'receita'));
  return `<div class="card" style="margin-bottom:16px">
    <div class="grid g3"><div class="field"><label>Extrato</label><div style="padding:8px 0;font-weight:700">${esc(imp.doc.conta?.banco || imp.file)}</div></div>
      <div class="field"><label>Período</label><div style="padding:8px 0;font-weight:700">${fmtDate(parseDate(imp.doc.periodo?.de || '')) || '—'} a ${fmtDate(parseDate(imp.doc.periodo?.ate || '')) || '—'}</div></div>
      <div class="field"><label>Selecionado</label><div style="padding:8px 0;font-weight:700"><span style="color:var(--ok)">+${money(ent)}</span> · <span style="color:var(--clay)">−${money(sai)}</span></div></div></div>
    <div class="hint">${n('novo')} novo(s) · ${n('agendado')} agendado(s) a pagar · ${n('baixa')} baixa(s) em contas já lançadas · ${n('fatura')} fatura(s) a marcar como paga · ${n('igual')} já importado(s)</div>
    ${imp.opening !== null ? `<label style="display:flex;gap:10px;align-items:center;margin-top:10px"><input type="checkbox" id="extOpen" ${imp.useOpening ? 'checked' : ''} style="width:20px;height:20px"> Usar o saldo anterior do extrato (<b class="num">${money(imp.opening)}</b>) como saldo inicial de ${ymLabel(imp.openYm)}</label>` : ''}
  </div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th><input type="checkbox" id="impAll" ${sel.length === imp.items.length ? 'checked' : ''}></th><th>Data</th><th>Descrição</th><th>Categoria</th><th>Centro de custo</th><th class="r">Valor</th><th>O que será feito</th></tr></thead><tbody>
  ${imp.items.map(x => { const [c, f] = ACT[x.act]; const isMov = x.kind === 'despesa' || x.kind === 'receita'; return `<tr><td><input type="checkbox" data-ion="${x.i}" ${x.on ? 'checked' : ''} ${['igual', 'semcartao', 'jalancada', 'agendfat'].includes(x.act) ? 'disabled' : ''}></td><td class="num">${fmtDate(x.date)}</td><td><b>${esc(x.desc)}</b><div class="hint">${TIPO_EXT[x.kind]}${isMov ? ' · ' + METHODS[x.method] : ''}${x.future ? ' · <b>agendado</b>' : ''}</div></td>
    <td>${isMov && ['novo', 'agendado'].includes(x.act) ? `<select class="input" data-icat="${x.i}" style="min-height:38px;padding:4px 8px">${catOptions(x.cat, x.kind)}</select>` : '—'}</td>
    <td>${isMov && !['igual', 'jalancada'].includes(x.act) ? `<select class="input" data-icc="${x.i}" style="min-height:38px;padding:4px 8px;min-width:100px">${ccOptions(x.cc)}</select>` : '—'}</td>
    <td class="r num"><b style="color:${x.kind === 'receita' ? 'var(--ok)' : 'inherit'}">${x.kind === 'receita' ? '+' : '−'}${money(x.amount)}</b>${x.note ? `<div class="hint">${esc(x.note)}</div>` : ''}${x.act === 'fatura' && Math.abs(x.invTotal - x.amount) > 0.005 ? `<div class="hint">fatura: ${money(x.invTotal)}</div>` : ''}</td>
    <td><span class="chip ${c}" style="white-space:normal">${f(x)}</span></td></tr>`; }).join('')}
  </tbody></table></div>
  <div class="actions" style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px"><button class="btn btn-ghost" data-act="impCancel">Cancelar</button><button class="btn btn-primary" data-act="impGo" ${sel.length || imp.useOpening ? '' : 'disabled'}>${ic('check')}Importar ${sel.length} movimento(s)</button></div>`;
}
async function doImportExtrato() {
  const imp = UI.imp; let n = 0, bx = 0, fx = 0;
  for (const it of imp.items.filter(x => x.on)) {
    if (it.act === 'agendado') { S.tx.push({ id: uid(), kind: it.kind, desc: it.desc, amount: it.amount, date: it.date, due: it.date, cat: it.cat, cc: it.cc, method: it.method, card: '', holder: '', inst: 1, insts: 1, group: '', paid: false, notes: 'Agendado no extrato', src: 'extrato' }); n++; }
    else if (it.act === 'novo') { S.tx.push({ id: uid(), kind: it.kind, desc: it.desc, amount: it.amount, date: it.date, due: it.date, cat: it.cat, cc: it.cc, method: it.method, card: '', holder: '', inst: 1, insts: 1, group: '', paid: true, paidOn: it.date, notes: '', src: 'extrato' }); n++; }
    else if (it.act === 'baixa') { const t = S.tx.find(t => t.id === it.match); if (t) { t.paid = true; t.paidOn = it.date; t.cc = it.cc; bx++; } }
    else if (it.act === 'fatura') { S.invoices[invKey(it.card, it.invYm)] = it.date; fx++; }
  }
  if (imp.useOpening && imp.opening !== null) { S.openings = S.openings || {}; S.openings[imp.openYm] = imp.opening; }
  await save(); UI.imp = null; UI.month = imp.openYm;
  toast(`Extrato importado: ${n} novo(s), ${bx} baixa(s), ${fx} fatura(s) paga(s)`); go('apagar');
}
function importCard() { return UI.imp.cardId === '__new' ? null : cardById(UI.imp.cardId); }
function txKey(cardId, date, desc, inst, insts) { return [cardId, date, keyDesc(desc), inst, insts].join('|'); }
function classifyImport() {
  const imp = UI.imp, card = importCard();
  for (const it of imp.items) {
    it.due = it.due0 || (card ? dayIn(addMonths(ymOf(invoiceDue(card, it.date)), it.inst - 1), card.dueDay) : (imp.invDue || it.date));
    const ex = card && S.tx.find(t => t.card === card.id && txKey(t.card, t.date, t.desc, t.inst, t.insts) === txKey(card.id, it.date, it.desc, it.inst, it.insts));
    it.match = ex ? ex.id : null;
    // mesma compra já no app (esta ou outra parcela): mantém o centro de custo e a categoria que você escolheu
    const sib = ex || (card && it.insts > 1 && S.tx.find(t => t.card === card.id && t.insts === it.insts && t.date === it.date && keyDesc(t.desc) === keyDesc(it.desc)));
    if (sib && !it.ccTouched && sib.cc) it.cc = sib.cc;
    else if (!it.ccTouched && (!it.ccName || it.ccHist)) {
      // compra nova sem centro de custo no arquivo nem no histórico: usa o padrão do portador do cartão
      const h = card && ((it.holderLast4 && card.holders.find(h => h.last4 === it.holderLast4)) || (it.holderName && card.holders.find(h => norm(h.name) === norm(it.holderName))));
      it.cc = (imp.defCc && S.costCenters.some(c => c.id === imp.defCc) ? imp.defCc : '') || (it.ccHist && findCc(it.ccName) ? findCc(it.ccName).id : '') || holderCc(h) || S.costCenters[0].id;
      it.ccDef = true;
    } else it.ccDef = false;
    if (sib && !it.catTouched && sib.cat) it.cat = sib.cat;
    it.st = !ex ? 'novo' : (Math.abs(ex.amount - it.amount) > 0.005 || ex.due !== it.due || ex.cc !== it.cc || ex.cat !== it.cat ? 'atualizar' : 'igual');
    it.on = it.st !== 'igual';
  }
}
function importPreview() {
  const imp = UI.imp, cc = imp.doc.cartao || {};
  const sel = imp.items.filter(x => x.on), tot = sum(imp.items.filter(x => imp.invDue ? x.due === imp.invDue : true));
  const counts = { novo: 0, atualizar: 0, igual: 0 }; imp.items.forEach(x => counts[x.st]++);
  return `<div class="card" style="margin-bottom:16px">
    <div class="grid g3">
      <div class="field"><label>Cartão</label><select class="input" id="impCard">${S.cards.map(c => `<option value="${c.id}" ${imp.cardId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__new" ${imp.cardId === '__new' ? 'selected' : ''}>+ Criar ${esc(cc.nome || 'novo cartão')}${cc.final ? ' (final ' + esc(cc.final) + ')' : ''}</option></select></div>
      <div class="field"><label>Arquivo</label><div style="padding:12px 0;font-weight:700">${esc(imp.file)}</div></div>
      <div class="field"><label>Fatura</label><div style="padding:12px 0;font-weight:700">${imp.invDue ? `Vence ${fmtDate(imp.invDue)} · ` : ''}<span class="num">${money(imp.invTotal ?? tot)}</span></div></div>
    </div>
    <div class="hint">${counts.novo} novo(s) · ${counts.atualizar} para atualizar · ${counts.igual} já importado(s) (desmarcados)</div>
    ${imp.items.some(x => x.ccDef) ? `<label style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px"><span>Compras ${imp.doc.origem === 'pdf' ? 'sem nome escrito no PDF' : 'sem centro de custo definido'} (${imp.items.filter(x => x.ccDef && x.due === (imp.invDue || x.due)).length} desta fatura) vão para:</span><select class="input" id="impDefCc" style="min-height:38px;padding:4px 8px;width:auto"><option value="">Automático (loja já vista ou padrão do portador)</option>${S.costCenters.map(c => `<option value="${c.id}" ${imp.defCc === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>` : ''}
    ${imp.items.some(x => x.insts > 1) ? '<div class="hint" style="margin-top:6px">Compra parcelada: ao trocar o centro de custo ou a categoria de uma parcela, todas as parcelas da compra mudam juntas (as desta fatura, as já lançadas e as futuras).</div>' : ''}
    ${imp.invDue ? `<label style="display:flex;gap:10px;align-items:center;margin-top:10px"><input type="checkbox" id="impPaid" ${imp.markPaid ? 'checked' : ''} style="width:20px;height:20px"> Marcar esta fatura como já paga</label>` : ''}
  </div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th><input type="checkbox" id="impAll" ${sel.length === imp.items.length ? 'checked' : ''}></th><th>Compra</th><th>Descrição</th><th>Portador</th><th>Parcela</th><th>Centro de custo</th><th>Vencimento</th><th>Categoria</th><th class="r">Valor</th><th>Situação</th></tr></thead><tbody>
  ${imp.items.map(x => `<tr><td><input type="checkbox" data-ion="${x.i}" ${x.on ? 'checked' : ''}></td><td class="num">${fmtDate(x.date)}</td><td><b>${esc(x.desc)}</b></td><td>${esc(x.holderName)}${x.holderLast4 ? ` <span class="hint">${esc(x.holderLast4)}</span>` : ''}</td>
    <td>${x.insts > 1 ? `<span class="chip">${x.inst}/${x.insts}</span>${x.fut ? ' <span class="hint">futura</span>' : ''}` : 'À vista'}</td>
    <td><select class="input" data-icc="${x.i}" style="min-height:38px;padding:4px 8px;min-width:100px">${ccOptions(x.cc)}</select></td><td class="num">${fmtDate(x.due)}</td>
    <td><select class="input" data-icat="${x.i}" style="min-height:38px;padding:4px 8px">${catOptions(x.cat, 'despesa')}</select></td>
    <td class="r num"><b>${money(x.amount)}</b></td><td><span class="chip ${x.st === 'novo' ? 'ok' : x.st === 'atualizar' ? 'pend' : ''}">${{ novo: 'Novo', atualizar: 'Atualizar', igual: 'Já existe' }[x.st]}</span></td></tr>`).join('')}
  </tbody></table></div>
  <div class="card" style="margin-top:16px"><h3>Resumo por centro de custo <span class="hint" style="font-weight:600">${imp.invDue ? 'desta fatura' : 'dos itens marcados'}</span></h3>
    <div class="list">${groupSum(imp.items.filter(x => imp.invDue ? x.due === imp.invDue : x.on), x => x.cc).map(([id, v]) => `<div class="row" style="padding:8px 0"><div class="grow">${ccChip(id)}</div><div class="amt num">${money(v)}</div></div>`).join('')}</div></div>
  <div class="actions" style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px"><button class="btn btn-ghost" data-act="impCancel">Cancelar</button><button class="btn btn-primary" data-act="impGo" ${sel.length || imp.markPaid ? '' : 'disabled'}>${ic('check')}Importar ${sel.length} lançamento(s)</button></div>`;
}
async function doImport() {
  const imp = UI.imp, cc = imp.doc.cartao || {};
  let card = importCard();
  if (!card) {
    const holders = [{ id: uid(), name: cc.titular || 'Titular', last4: String(cc.final || ''), extra: false }];
    card = { id: uid(), name: cc.nome || 'Cartão', bank: cc.banco || '', brand: cc.bandeira || '', last4: String(cc.final || ''), closingDay: +cc.fechamento || 1, dueDay: +cc.vencimento || +(imp.invDue || '').slice(8) || 10, limit: parseMoney(cc.limite || 0), color: PALETTE[S.cards.length % 4], holders };
    S.cards.push(card);
  }
  const holderFor = it => {
    let h = (it.holderLast4 && card.holders.find(h => h.last4 === it.holderLast4)) || (it.holderName && card.holders.find(h => norm(h.name) === norm(it.holderName)));
    if (!h && (it.holderName || it.holderLast4)) { h = { id: uid(), name: it.holderName || 'Final ' + it.holderLast4, last4: it.holderLast4, extra: true }; card.holders.push(h); }
    return (h || card.holders[0]).id;
  };
  let n = 0, u = 0;
  const groups = {};
  for (const it of imp.items.filter(x => x.on)) {
    const ex = it.match && S.tx.find(t => t.id === it.match);
    if (ex) { Object.assign(ex, { amount: it.amount, due: it.due, cat: it.cat, cc: it.cc }); u++; continue; }
    let group = '';
    if (it.insts > 1) {
      const gk = [it.date, keyDesc(it.desc), it.insts].join('|');
      group = groups[gk] || S.tx.find(t => t.card === card.id && t.group && [t.date, keyDesc(t.desc), t.insts].join('|') === gk)?.group || uid();
      groups[gk] = group;
    }
    S.tx.push({ id: uid(), kind: 'despesa', desc: it.desc, amount: it.amount, date: it.date, due: it.due, cat: it.cat, method: 'cartao', card: card.id, holder: holderFor(it), cc: it.cc, inst: it.inst, insts: it.insts, group, paid: false, notes: '', src: 'import' });
    n++;
  }
  // centro de custo/categoria trocados aqui valem também para as outras parcelas já lançadas da mesma compra
  for (const it of imp.items.filter(x => x.insts > 1 && (x.ccTouched || x.catTouched))) {
    S.tx.filter(t => t.card === card.id && t.insts === it.insts && t.date === it.date && keyDesc(t.desc) === keyDesc(it.desc)).forEach(t => {
      if (it.ccTouched && t.cc !== it.cc) { t.cc = it.cc; u++; }
      if (it.catTouched && t.cat !== it.cat) t.cat = it.cat;
    });
  }
  if (imp.markPaid && imp.invDue) S.invoices[invKey(card.id, ymOf(imp.invDue))] = todayStr();
  await save(); UI.imp = null; UI.month = imp.invDue ? ymOf(imp.invDue) : UI.month;
  toast(`Importação concluída: ${n} novo(s), ${u} atualizado(s)`);
  go('apagar');
}

/* =========================================================
   RELATÓRIOS
   ========================================================= */
function monthsRange(a, b) { if (a > b) [a, b] = [b, a]; const out = []; for (let m = a; m <= b && out.length < 36; m = addMonths(m, 1)) out.push(m); return out; }
function reportData() {
  const R = UI.rep;
  if (R.tab === 'futuro') {
    const start = ymOf(todayStr()), months = monthsRange(start, addMonths(start, 11));
    const fut = S.tx.filter(t => t.kind === 'despesa' && t.insts > 1 && !isPaid(t) && ymOf(t.due) >= start);
    const groups = {};
    fut.forEach(t => { const g = t.group || t.id; (groups[g] = groups[g] || []).push(t); });
    const rows = Object.values(groups).map(arr => { arr.sort((a, b) => a.inst - b.inst); const t = arr[0]; const c = cardById(t.card); return [t.desc, isCardTx(t) ? `${c?.name || ''}${holderName(c, t.holder) ? ' · ' + holderName(c, t.holder) : ''}` : METHODS[t.method], `${t.inst}/${t.insts}`, t.amount, arr.length, sum(arr), ymShort(ymOf(arr[arr.length - 1].due))]; }).sort((a, b) => b[5] - a[5]);
    const perMonth = months.map(m => sum(fut.filter(t => ymOf(t.due) === m)));
    return { title: 'Parcelas futuras (compromissos)', months, perMonth, head: ['Compra', 'Cartão / forma', 'Próx. parcela', 'Valor parcela', 'Restantes', 'Valor restante', 'Última'], money: [3, 5], body: rows, foot: ['Total comprometido', '', '', '', rows.reduce((a, r) => a + r[4], 0), sum(rows, r => r[5]), ''] };
  }
  const months = monthsRange(R.from, R.to);
  const desp = S.tx.filter(t => t.kind === 'despesa' && months.includes(ymOf(t.due)));
  if (R.tab === 'cc') {
    const rec = S.tx.filter(t => t.kind === 'receita' && months.includes(ymOf(t.due)));
    const body = [], foot = ['Total', ...months.map(() => 0), 0, 0, 0];
    for (const c of S.costCenters) {
      const d = desp.filter(t => t.cc === c.id), r = rec.filter(t => t.cc === c.id); if (!d.length && !r.length) continue;
      const row = [c.name, ...months.map(m => sum(d.filter(t => ymOf(t.due) === m))), sum(d), sum(r), r2(sum(d) - sum(r))]; body.push(row);
      row.slice(1).forEach((v, i) => foot[i + 1] = r2(foot[i + 1] + v));
    }
    const n = months.length;
    return { title: `Por centro de custo · ${ymShort(months[0])} a ${ymShort(months[n - 1])}`, months, desp, head: ['Centro de custo', ...months.map(ymShort), 'Despesas', 'Recebido', 'Saldo'], money: Array.from({ length: n + 3 }, (_, i) => i + 1), body, foot };
  }
  if (R.tab === 'cat') {
    const cats = groupSum(desp, t => t.cat).map(x => x[0]); const total = sum(desp);
    const body = cats.map(id => { const vs = months.map(m => sum(desp.filter(t => t.cat === id && ymOf(t.due) === m))); const tt = r2(vs.reduce((a, b) => a + b, 0)); return [catById(id).name, ...vs, tt, total ? (tt / total * 100).toFixed(1).replace('.', ',') + '%' : '0%']; });
    return { title: `Gastos por categoria · ${ymShort(months[0])} a ${ymShort(months[months.length - 1])}`, months, cats, desp, head: ['Categoria', ...months.map(ymShort), 'Total', '%'], money: months.map((_, i) => i + 1).concat(months.length + 1), body, foot: ['Total', ...months.map(m => sum(desp.filter(t => ymOf(t.due) === m))), total, '100%'] };
  }
  // por cartão e portador
  const body = [];
  for (const c of S.cards) {
    const ct = desp.filter(t => t.card === c.id && t.method === 'cartao'); if (!ct.length) continue;
    body.push([c.name, '', ...months.map(m => sum(ct.filter(t => ymOf(t.due) === m))), sum(ct)]);
    for (const h of c.holders) { const ht = ct.filter(t => t.holder === h.id); if (ht.length) body.push(['', h.name + (h.extra ? ' (adicional)' : ' (titular)'), ...months.map(m => sum(ht.filter(t => ymOf(t.due) === m))), sum(ht)]); }
  }
  for (const [k, l] of Object.entries(METHODS)) { if (k === 'cartao') continue; const mt = desp.filter(t => t.method === k); if (mt.length) body.push([l, '', ...months.map(m => sum(mt.filter(t => ymOf(t.due) === m))), sum(mt)]); }
  return { title: `Gastos por cartão e adicional · ${ymShort(months[0])} a ${ymShort(months[months.length - 1])}`, months, desp, head: ['Cartão / forma', 'Portador', ...months.map(ymShort), 'Total'], money: months.map((_, i) => i + 2).concat(months.length + 2), body, foot: ['Total', '', ...months.map(m => sum(desp.filter(t => ymOf(t.due) === m))), sum(desp)] };
}
function vRelatorios() {
  const R = UI.rep, D = reportData();
  const fmtCell = (v, i) => (D.money.includes(i) && typeof v === 'number') ? money(v) : esc(v);
  return `
  <div class="top"><div><h1>Relatórios</h1><div class="sub">${esc(D.title)}</div></div>
    <div style="display:flex;gap:8px"><button class="btn btn-ghost" data-act="expRep" data-fmt="xlsx">${ic('dl')}Excel</button><button class="btn btn-primary" data-act="expRep" data-fmt="pdf">${ic('dl')}PDF</button></div></div>
  <div class="filters-bar">
    <div class="seg">${[['cat', 'Por categoria'], ['cc', 'Por centro de custo'], ['cartao', 'Por cartão e adicional'], ['futuro', 'Parcelas futuras']].map(([k, l]) => `<button data-rtab="${k}" class="${R.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${R.tab !== 'futuro' ? `<div style="display:flex;gap:10px;align-items:center"><span class="hint">De</span><input class="input" type="month" data-rf="from" value="${R.from}" style="min-height:42px;width:auto"><span class="hint">até</span><input class="input" type="month" data-rf="to" value="${R.to}" style="min-height:42px;width:auto"></div>` : '<span class="hint">Próximos 12 meses · apenas parcelas ainda não pagas</span>'}
  </div>
  <div class="card" style="margin-bottom:16px"><div class="chart-box"><canvas id="chRep"></canvas></div></div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr>${D.head.map((h, i) => `<th class="${D.money.includes(i) || /^\d|Total|%|Restantes/.test(h) && i ? 'r' : ''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>
  ${D.body.length ? D.body.map(r => `<tr>${r.map((v, i) => `<td class="${typeof v === 'number' || /%$/.test(v) ? 'r num' : ''}">${i === 0 && v ? `<b>${esc(v)}</b>` : fmtCell(v, i)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${D.head.length}" class="empty">Sem dados no período.</td></tr>`}
  </tbody><tfoot><tr>${D.foot.map((v, i) => `<td class="${typeof v === 'number' || /%$/.test(v) ? 'r num' : ''}">${fmtCell(v, i)}</td>`).join('')}</tr></tfoot></table></div>`;
}
function afterRelatorios() {
  const R = UI.rep, D = reportData(), cv = $('#chRep'); if (!cv) return;
  const opts = { maintainAspectRatio: false, scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: v => money(v) } } }, plugins: { tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${money(c.raw)}` } } } };
  let datasets;
  if (R.tab === 'futuro') datasets = [{ label: 'Parcelas a pagar', data: D.perMonth, backgroundColor: '#E0745E', borderRadius: 6 }];
  else if (R.tab === 'cc') datasets = S.costCenters.map(c => ({ label: c.name, data: D.months.map(m => sum(D.desp.filter(t => t.cc === c.id && ymOf(t.due) === m))), backgroundColor: c.color })).filter(ds => ds.data.some(v => v));
  else if (R.tab === 'cat') datasets = D.cats.map(id => ({ label: catById(id).name, data: D.months.map(m => sum(D.desp.filter(t => t.cat === id && ymOf(t.due) === m))), backgroundColor: catById(id).color }));
  else {
    const series = S.cards.map((c, i) => ({ label: c.name, f: t => t.card === c.id && t.method === 'cartao', color: c.color || PALETTE[i] }));
    series.push({ label: 'Outras formas', f: t => !isCardTx(t), color: '#D9B26F' });
    datasets = series.map(s => ({ label: s.label, data: D.months.map(m => sum(D.desp.filter(t => s.f(t) && ymOf(t.due) === m))), backgroundColor: s.color })).filter(ds => ds.data.some(v => v));
  }
  charts.push(new Chart(cv, { type: 'bar', data: { labels: D.months.map(ymShort), datasets }, options: opts }));
}

/* ---------- exportação ---------- */
function exportTable({ title, head, body, foot, money: mcols }, fmt, fname) {
  const cell = (v, i) => (mcols.includes(i) && typeof v === 'number') ? money(v) : (v ?? '');
  if (fmt === 'xlsx') {
    const ws = XLSX.utils.aoa_to_sheet([[title], [], head, ...body, ...(foot ? [foot] : [])]);
    ws['!cols'] = head.map((_, i) => ({ wch: i < 2 ? 32 : 14 }));
    const range = XLSX.utils.decode_range(ws['!ref']);
    for (let R = 3; R <= range.e.r; R++) for (const C of mcols) { const a = ws[XLSX.utils.encode_cell({ r: R, c: C })]; if (a && a.t === 'n') a.z = '"R$" #,##0.00'; }
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Relatório');
    XLSX.writeFile(wb, fname + '.xlsx');
  } else {
    const { jsPDF } = window.jspdf; const doc = new jsPDF({ orientation: head.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
    doc.setFillColor(15, 61, 58); doc.rect(0, 0, doc.internal.pageSize.getWidth(), 64, 'F');
    doc.setTextColor(242, 230, 214); doc.setFontSize(16); doc.text('Minhas Contas', 40, 30); doc.setFontSize(11); doc.text(title, 40, 48);
    doc.setTextColor(16, 48, 46);
    doc.autoTable({
      startY: 84, head: [head], body: body.map(r => r.map(cell)), foot: foot ? [foot.map(cell)] : undefined,
      styles: { fontSize: 8.5, cellPadding: 5 }, headStyles: { fillColor: [15, 61, 58], textColor: [242, 230, 214] },
      footStyles: { fillColor: [242, 230, 214], textColor: [15, 61, 58], fontStyle: 'bold' }, alternateRowStyles: { fillColor: [250, 245, 238] },
      columnStyles: Object.fromEntries(mcols.map(i => [i, { halign: 'right' }])),
      didDrawPage: () => { doc.setFontSize(8); doc.setTextColor(94, 111, 108); doc.text(`Gerado em ${fmtDate(todayStr())}`, 40, doc.internal.pageSize.getHeight() - 20); }
    });
    doc.save(fname + '.pdf');
  }
}
function exportTx(fmt) {
  const list = filteredTx();
  const body = list.map(t => { const c = cardById(t.card); return [fmtDate(t.due), fmtDate(t.date), t.desc + (t.insts > 1 ? ` (${t.inst}/${t.insts})` : ''), catById(t.cat).name, ccById(t.cc).name, isCardTx(t) ? `${c?.name || ''}${holderName(c, t.holder) ? ' · ' + holderName(c, t.holder) : ''}` : METHODS[t.method], { pago: 'Pago', atrasado: 'Atrasado', pendente: 'A pagar' }[statusOf(t)], t.kind === 'receita' ? -t.amount : t.amount]; });
  const total = sum(body, r => r[7]);
  const ccRows = ccSummary(list.filter(t => t.kind === 'despesa'), list.filter(t => t.kind === 'receita'));
  body.push(['', '', '', '', '', '', '', ''], ['', '', 'RESUMO POR CENTRO DE CUSTO', '', 'Despesas', 'Recebido', 'Saldo', ''], ...ccRows.map(x => ['', '', x.c.name, '', money(x.desp), money(x.rec), money(x.saldo), '']));
  exportTable({ title: 'Lançamentos filtrados' + (UI.f.mode === 'mes' ? ' · ' + ymLabel(UI.f.month) : ''), head: ['Vencimento', 'Compra', 'Descrição', 'Categoria', 'Centro de custo', 'Pagamento', 'Situação', 'Valor'], body, foot: ['Total', '', '', '', '', '', '', total], money: [7] }, fmt, 'lancamentos-' + todayStr());
}

/* =========================================================
   SINCRONIZAÇÃO (repositório privado no GitHub)
   O arquivo enviado é o mesmo do backup: dados criptografados
   com a senha. Cada registro tem um carimbo de alteração para
   juntar mudanças feitas em aparelhos diferentes.
   ========================================================= */
const SYNC_COLS = ['tx', 'cards', 'categories', 'costCenters'];
const SYNC_MAPS = ['invoices', 'openings'];
const SYNC_FILE = 'dados-minhas-contas.json';
let snap = null, syncing = false, syncAgain = false, syncTimer = null;
const SYNC = { status: 'off', at: 0, msg: '' };

function syncKeys(X) {
  const cur = {};
  for (const c of SYNC_COLS) for (const it of (X[c] || [])) cur[c + ':' + it.id] = JSON.stringify(it);
  for (const m of SYNC_MAPS) for (const [k, v] of Object.entries(X[m] || {})) cur[m + ':' + k] = JSON.stringify(v);
  for (const [k, v] of Object.entries(X.settings || {})) if (k !== 'lastBackup') cur['settings:' + k] = JSON.stringify(v);
  return cur;
}
/** Marca com a hora atual o que mudou desde a última gravação. */
function stampChanges() {
  S.st = S.st || {}; S.del = S.del || {};
  const cur = syncKeys(S), now = Date.now();
  if (snap) {
    for (const [k, v] of Object.entries(cur)) if (snap[k] !== v) { S.st[k] = now; delete S.del[k]; }
    for (const k of Object.keys(snap)) if (!(k in cur)) { S.del[k] = now; delete S.st[k]; }
  }
  snap = cur;
}
/** Junta duas versões: em cada registro vence a alteração mais recente. */
function mergeData(A, B) {
  const tA = k => (A.st || {})[k] || 0, tB = k => (B.st || {})[k] || 0;
  const dA = k => (A.del || {})[k] || 0, dB = k => (B.del || {})[k] || 0;
  const R = JSON.parse(JSON.stringify(A)); R.st = { ...(A.st || {}) }; R.del = { ...(A.del || {}) };
  for (const [k, t] of Object.entries(B.st || {})) if (!(R.st[k] >= t)) R.st[k] = t;
  for (const [k, t] of Object.entries(B.del || {})) if (!(R.del[k] >= t)) R.del[k] = t;
  const pick = (k, a, b) => {
    let v = a === undefined ? b : b === undefined ? a : (tB(k) > tA(k) ? b : a);
    const vt = v === a ? tA(k) : tB(k), dt = Math.max(dA(k), dB(k));
    if (a === undefined && dA(k) >= tB(k) && dA(k)) v = undefined;
    if (b === undefined && dB(k) >= tA(k) && dB(k)) v = undefined;
    if (v !== undefined && dt && dt >= vt) v = undefined;
    return v;
  };
  for (const c of SYNC_COLS) {
    const am = new Map((A[c] || []).map(x => [x.id, x])), bm = new Map((B[c] || []).map(x => [x.id, x]));
    const ids = [...am.keys(), ...[...bm.keys()].filter(id => !am.has(id))];
    R[c] = ids.map(id => pick(c + ':' + id, am.get(id), bm.get(id))).filter(Boolean).map(x => JSON.parse(JSON.stringify(x)));
  }
  for (const m of SYNC_MAPS) {
    const a = A[m] || {}, b = B[m] || {}; R[m] = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const v = pick(m + ':' + k, a[k], b[k]); if (v !== undefined) R[m][k] = v; }
  }
  const sa = A.settings || {}, sb = B.settings || {}; R.settings = { ...sa };
  for (const k of Object.keys(sb)) if (k !== 'lastBackup' && tB('settings:' + k) > tA('settings:' + k)) R.settings[k] = sb[k];
  // categorias/centros com o mesmo nome criados em aparelhos diferentes viram um só
  for (const [c, f] of [['categories', 'cat'], ['costCenters', 'cc']]) {
    const seen = new Map(), remap = {};
    R[c] = R[c].filter(x => { const key = norm(x.name) + '|' + (x.kind || ''); if (seen.has(key)) { remap[x.id] = seen.get(key); return false; } seen.set(key, x.id); return true; });
    if (Object.keys(remap).length) R.tx.forEach(t => { if (remap[t[f]]) t[f] = remap[t[f]]; });
  }
  return R;
}
const hashStr = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length; };
const isFresh = X => !X.tx.length && !X.cards.length;

async function gh(method, body, raw) {
  const c = S.settings.sync;
  const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${SYNC_FILE}${method === 'GET' ? '?t=' + Date.now() : ''}`, {
    method, cache: 'no-store', body: body ? JSON.stringify(body) : undefined,
    headers: { Authorization: 'Bearer ' + c.token, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', ...(body ? { 'Content-Type': 'application/json' } : {}) }
  });
  if (method === 'GET' && r.status === 404) return null;
  if (!r.ok) { const e = new Error('GitHub ' + r.status); e.status = r.status; throw e; }
  return raw ? r.text() : r.json();
}
async function ghRead() {
  const j = await gh('GET'); if (!j) return null;
  const text = j.content && j.encoding === 'base64' ? TD.decode(unb64(j.content.replace(/\s/g, ''))) : await gh('GET', null, true);
  return { sha: j.sha, doc: JSON.parse(text) };
}
function askPassword(msg) {
  return new Promise(res => {
    const m = openModal(`<h2>Senha de outro aparelho</h2><p>${msg}</p><div class="field"><label>Senha</label><input class="input" type="password" id="apw"></div>
      <div class="actions"><button class="btn btn-ghost" data-x>Agora não</button><button class="btn btn-primary" data-ok>Continuar</button></div>`);
    m.querySelector('[data-x]').onclick = () => { closeModal(); res(null); };
    m.querySelector('[data-ok]').onclick = () => { const v = m.querySelector('#apw').value; closeModal(); res(v); };
  });
}
/** Abre os dados da nuvem; se a senha for diferente, pede a senha e passa a usá-la. */
async function decryptRemote(doc) {
  if (doc.meta.salt === META.salt && doc.meta.iter === META.iter) return decryptObj(KEY, doc.data);
  const pass = await askPassword('Os dados da nuvem usam a senha de outro aparelho (ou ela foi alterada lá). Digite essa senha para sincronizar. Ela passa a valer também aqui.');
  if (!pass) return null;
  try {
    const k = await deriveKey(pass, doc.meta.salt, doc.meta.iter), d = await decryptObj(k, doc.data);
    META = doc.meta; KEY = k; await DB.set('meta', META); return d;
  } catch { toast('Senha incorreta'); return null; }
}
function setSync(status, msg = '') {
  SYNC.status = status; SYNC.msg = msg; if (status === 'ok') SYNC.at = Date.now();
  const el = $('#syncInfo'); if (el) el.innerHTML = syncLabel();
  const dot = $('#syncDot'); if (dot) dot.className = 'sync-dot ' + status;
  const sd = $('#sideDot'), sl = $('#sideSync'); if (sd && sl) { const on = !!S?.settings?.sync?.token; sd.className = 'sync-dot ' + (on ? status : 'off'); sl.textContent = on ? ({ ok: 'Sincronizado', run: 'Sincronizando…', offline: 'Offline', senha: 'Aguardando senha', token: 'Erro no token', erro: 'Erro ao sincronizar' }[status] || '') : ''; }
}
function syncLabel() {
  const t = SYNC.at ? new Date(SYNC.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  return ({ off: 'Desligada', run: 'Sincronizando…', ok: `Sincronizado às ${t}`, offline: 'Sem internet: envia quando voltar', token: 'Token sem acesso: confira o token e o repositório', senha: 'Aguardando a senha do outro aparelho', erro: 'Erro ao sincronizar: ' + SYNC.msg }[SYNC.status]) || '';
}
function scheduleSync(ms = 4000) { if (!S?.settings?.sync?.token) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(), ms); }
async function syncNow() {
  if (!S || !S.settings.sync?.token) return setSync('off');
  if (syncing) { syncAgain = true; return; }
  syncing = true; setSync('run');
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const st = (await DB.get('syncState')) || {};
      const remote = await ghRead(); if (!S) return;
      let need = true;
      if (remote) {
        if (remote.sha !== st.sha) {
          const rS = await decryptRemote(remote.doc); if (!S) return;
          if (!rS) return setSync('senha');
          const before = JSON.stringify(S);
          if (!st.sha && isFresh(S)) { const keep = S.settings.sync; S = rS; S.settings.sync = keep; }
          else S = mergeData(S, rS);
          migrate(); snap = null; stampChanges();
          if (JSON.stringify(S) !== before) { await DB.set('data', await encryptObj(KEY, S)); renderView(); }
          need = JSON.stringify(S) !== JSON.stringify(rS);
        } else need = hashStr(JSON.stringify(S)) !== st.hash;
      }
      if (!need) { await DB.set('syncState', { sha: remote.sha, hash: hashStr(JSON.stringify(S)) }); break; }
      const doc = { formato: 'minhas-contas/backup', versao: 1, criado: new Date().toISOString(), meta: META, data: await encryptObj(KEY, S) };
      try {
        const res = await gh('PUT', { message: 'Sincronização ' + new Date().toLocaleString('pt-BR'), content: b64(TE.encode(JSON.stringify(doc))), ...(remote ? { sha: remote.sha } : {}) });
        await DB.set('syncState', { sha: res.content.sha, hash: hashStr(JSON.stringify(S)) });
        break;
      } catch (e) { if (e.status === 409 || e.status === 422) continue; throw e; }
    }
    setSync('ok');
  } catch (e) {
    console.error(e);
    setSync(!navigator.onLine || e instanceof TypeError ? 'offline' : (e.status === 401 || e.status === 403 || e.status === 404) ? 'token' : 'erro', e.message);
  } finally { syncing = false; if (syncAgain) { syncAgain = false; scheduleSync(800); } }
}
addEventListener('online', () => scheduleSync(300));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(300); });

function syncCard() {
  const c = S.settings.sync || {};
  return `<div class="card"><h3>Sincronização entre aparelhos <span class="sync-dot ${c.token ? SYNC.status : 'off'}" id="syncDot"></span></h3>
    ${c.token ? `<p style="margin-top:0">Ligada com <b>${esc(c.owner)}/${esc(c.repo)}</b></p><p class="hint" id="syncInfo">${syncLabel()}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-primary" data-act="syncNow">${ic('check')}Sincronizar agora</button><button class="btn btn-ghost" data-act="syncSetup">Alterar</button><button class="btn btn-ghost" data-act="syncOff" style="color:var(--clay)">Desligar</button></div>`
    : `<p class="hint" style="margin-top:0">Use os mesmos dados no tablet e no computador. Os dados vão criptografados com a sua senha para um repositório <b>privado</b> no seu GitHub.</p><button class="btn btn-primary" data-act="syncSetup">Ligar sincronização</button>`}
  </div>`;
}
function syncSetupModal() {
  const c = S.settings.sync || {};
  const m = openModal(`<h2><span>Ligar sincronização</span><button class="icon-btn" data-close>${ic('x')}</button></h2>
    <ol style="margin:0 0 16px;padding-left:20px;line-height:1.6" class="hint">
      <li>No GitHub, crie um repositório <b>Private</b> chamado <b>minhas-contas-dados</b>.</li>
      <li>Crie um token em <b>github.com/settings/personal-access-tokens/new</b>: em <i>Repository access</i> escolha <i>Only select repositories</i> → minhas-contas-dados; em <i>Permissions → Contents</i> escolha <b>Read and write</b>.</li>
      <li>Cole o token abaixo. Faça isso nos dois aparelhos com os mesmos dados.</li></ol>
    <div class="grid g2"><div class="field"><label>Usuário do GitHub</label><input class="input" id="sOwner" value="${esc(c.owner || 'alinenunesjg-spec')}" autocapitalize="off"></div>
    <div class="field"><label>Repositório privado</label><input class="input" id="sRepo" value="${esc(c.repo || 'minhas-contas-dados')}" autocapitalize="off"></div>
    <div class="field span2"><label>Token</label><input class="input" id="sToken" type="password" value="${esc(c.token || '')}" placeholder="github_pat_…" autocapitalize="off" autocomplete="off"></div></div>
    <div class="lock-err" id="sErr"></div>
    <div class="actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-save>${ic('check')}Conectar</button></div>`);
  m.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
  m.querySelector('[data-save]').onclick = async () => {
    const cfg = { owner: m.querySelector('#sOwner').value.trim(), repo: m.querySelector('#sRepo').value.trim(), token: m.querySelector('#sToken').value.trim() };
    const err = m.querySelector('#sErr'); if (!cfg.owner || !cfg.repo || !cfg.token) return err.textContent = 'Preencha os três campos.';
    const old = S.settings.sync; S.settings.sync = cfg; err.textContent = 'Testando acesso…';
    try {
      const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`, { headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json' } });
      if (r.status === 401) throw new Error('Token inválido ou expirado.');
      if (r.status === 404 || r.status === 403) throw new Error('O token não tem acesso a esse repositório. Confira o nome e as permissões.');
      if (!r.ok) throw new Error('GitHub respondeu ' + r.status);
      const info = await r.json(); if (!info.private) throw new Error('Esse repositório é público. Use um repositório Private.');
    } catch (e) { S.settings.sync = old; return err.textContent = e instanceof TypeError ? 'Sem conexão com o GitHub.' : e.message; }
    await DB.set('syncState', {}); await save(); closeModal(); renderView(); toast('Sincronização ligada'); syncNow();
  };
}

/* =========================================================
   AJUSTES
   ========================================================= */
function vConfig() {
  return `
  <div class="top"><div><h1>Ajustes</h1><div class="sub">Categorias, segurança e backup</div></div></div>
  <div class="cols">
    <div class="card"><h3>Categorias <button class="btn btn-ghost btn-sm" data-act="newCat">${ic('plus')}Nova</button></h3>
      <div class="list">${S.categories.map(c => `<div class="row"><span style="width:16px;height:16px;border-radius:50%;background:${c.color}"></span><div class="grow"><div class="t">${esc(c.name)}</div><div class="s">${c.kind === 'receita' ? 'Receita' : 'Despesa'} · ${S.tx.filter(t => t.cat === c.id).length} lançamento(s)</div></div><button class="icon-btn" data-act="editCat" data-id="${c.id}">${ic('edit')}</button></div>`).join('')}</div>
    </div>
    <div style="display:flex;flex-direction:column;gap:18px">
      <div class="card"><h3>Centros de custo <button class="btn btn-ghost btn-sm" data-act="newCc">${ic('plus')}Novo</button></h3>
        <p class="hint" style="margin-top:0">Separa o que é seu do que é de quem usa seus cartões. O primeiro da lista é o seu.</p>
        <div class="list">${S.costCenters.map(c => `<div class="row"><span style="width:16px;height:16px;border-radius:50%;background:${c.color}"></span><div class="grow"><div class="t">${esc(c.name)}</div><div class="s">${S.tx.filter(t => t.cc === c.id).length} lançamento(s)</div></div><button class="icon-btn" data-act="editCc" data-id="${c.id}">${ic('edit')}</button></div>`).join('')}</div>
      </div>
      <div class="card"><h3>Segurança</h3>
        <div class="field"><label>Bloquear automaticamente após</label><select class="input" id="autoLock">${[[1, '1 minuto'], [3, '3 minutos'], [5, '5 minutos'], [10, '10 minutos'], [15, '15 minutos'], [0, 'Nunca']].map(([v, l]) => `<option value="${v}" ${S.settings.autoLock === v ? 'selected' : ''}>${l} sem uso</option>`).join('')}</select></div>
        <label style="display:flex;gap:10px;align-items:center;margin-top:14px"><input type="checkbox" id="hideOnOpen" ${S.settings.hideOnOpen !== false ? 'checked' : ''} style="width:22px;height:22px"> Abrir com os valores ocultos (privacidade)</label>
        <button class="btn btn-ghost" data-act="chPass" style="margin-top:12px">${ic('lock')}Alterar senha</button>
      </div>
      ${syncCard()}
      <div class="card"><h3>Backup</h3>
        <p class="hint" style="margin-top:0">${S.settings.sync?.token ? 'Os dados também estão no seu repositório privado (sincronização).' : 'Os dados ficam <b>somente neste aparelho</b>.'} Faça backup com frequência e guarde o arquivo no Drive ou e-mail. Ele vai criptografado e só abre com a sua senha.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-primary" data-act="backup">${ic('dl')}Fazer backup</button><label class="btn btn-ghost">${ic('up')}Restaurar backup<input type="file" id="restoreFile" accept=".json,application/json" hidden></label></div>
        ${S.settings.lastBackup ? `<p class="hint">Último backup: ${fmtDate(S.settings.lastBackup)}</p>` : ''}
      </div>
      <div class="card"><h3>Zona de perigo</h3><button class="btn btn-clay" data-act="wipe">${ic('trash')}Apagar todos os dados</button></div>
    </div>
  </div>`;
}
function catModal(c) {
  const isNew = !c, d = c || { name: '', color: PALETTE[S.categories.length % PALETTE.length], kind: 'despesa' };
  const m = openModal(`<h2><span>${isNew ? 'Nova categoria' : 'Editar categoria'}</span><button class="icon-btn" data-close>${ic('x')}</button></h2>
    <div class="grid"><div class="field"><label>Nome</label><input class="input" id="cn" value="${esc(d.name)}"></div>
    <div class="field"><label>Tipo</label><select class="input" id="ck"><option value="despesa">Despesa</option><option value="receita" ${d.kind === 'receita' ? 'selected' : ''}>Receita</option></select></div>
    <div class="field"><label>Cor</label><div class="swatches">${PALETTE.map(p => `<button type="button" data-color="${p}" class="${d.color === p ? 'on' : ''}" style="background:${p}"></button>`).join('')}</div></div></div>
    <div class="actions">${!isNew ? `<button class="btn btn-ghost" data-del style="margin-right:auto;color:var(--clay)">${ic('trash')}Excluir</button>` : ''}<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-save>Salvar</button></div>`);
  let color = d.color;
  m.querySelectorAll('[data-color]').forEach(b => b.onclick = () => { color = b.dataset.color; m.querySelectorAll('[data-color]').forEach(x => x.classList.toggle('on', x === b)); });
  m.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
  m.querySelector('[data-save]').onclick = async () => {
    const name = m.querySelector('#cn').value.trim(); if (!name) return toast('Informe o nome');
    if (isNew) S.categories.push({ id: uid(), name, color, kind: m.querySelector('#ck').value }); else Object.assign(c, { name, color, kind: m.querySelector('#ck').value });
    await save(); closeModal(); renderView();
  };
  const del = m.querySelector('[data-del]');
  if (del) del.onclick = async () => {
    const n = S.tx.filter(t => t.cat === c.id).length, fallback = S.categories.find(x => x.id !== c.id && norm(x.name) === 'OUTROS') || S.categories.find(x => x.id !== c.id);
    if (!fallback) return toast('Mantenha pelo menos uma categoria');
    if (!await confirmBox(`Excluir “${esc(c.name)}”?${n ? ` Os ${n} lançamento(s) dela irão para “${esc(fallback.name)}”.` : ''}`, 'Excluir')) return;
    S.tx.forEach(t => { if (t.cat === c.id) t.cat = fallback.id; }); S.categories = S.categories.filter(x => x.id !== c.id);
    await save(); renderView();
  };
}
function ccModal(c) {
  const isNew = !c, d = c || { name: '', color: PALETTE[(S.costCenters.length * 3) % PALETTE.length] };
  const m = openModal(`<h2><span>${isNew ? 'Novo centro de custo' : 'Editar centro de custo'}</span><button class="icon-btn" data-close>${ic('x')}</button></h2>
    <div class="grid"><div class="field"><label>Nome</label><input class="input" id="ccn" value="${esc(d.name)}" placeholder="Ex.: Irmã, Mãe, Casa…"></div>
    <div class="field"><label>Cor</label><div class="swatches">${PALETTE.map(p => `<button type="button" data-color="${p}" class="${d.color === p ? 'on' : ''}" style="background:${p}"></button>`).join('')}</div></div></div>
    <div class="actions">${!isNew && S.costCenters[0] !== c ? `<button class="btn btn-ghost" data-del style="margin-right:auto;color:var(--clay)">${ic('trash')}Excluir</button>` : ''}<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-save>Salvar</button></div>`);
  let color = d.color;
  m.querySelectorAll('[data-color]').forEach(b => b.onclick = () => { color = b.dataset.color; m.querySelectorAll('[data-color]').forEach(x => x.classList.toggle('on', x === b)); });
  m.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
  m.querySelector('[data-save]').onclick = async () => {
    const name = m.querySelector('#ccn').value.trim(); if (!name) return toast('Informe o nome');
    if (isNew) S.costCenters.push({ id: uid(), name, color }); else Object.assign(c, { name, color });
    await save(); closeModal(); renderView();
  };
  const del = m.querySelector('[data-del]');
  if (del) del.onclick = async () => {
    const n = S.tx.filter(t => t.cc === c.id).length, me = S.costCenters[0];
    if (!await confirmBox(`Excluir “${esc(c.name)}”?${n ? ` Os ${n} lançamento(s) irão para “${esc(me.name)}”.` : ''}`, 'Excluir')) return;
    S.tx.forEach(t => { if (t.cc === c.id) t.cc = me.id; }); S.costCenters = S.costCenters.filter(x => x !== c);
    await save(); renderView();
  };
}
function passModal() {
  const m = openModal(`<h2>Alterar senha</h2><div class="grid">
    <div class="field"><label>Senha atual</label><input class="input" type="password" id="p0"></div>
    <div class="field"><label>Nova senha</label><input class="input" type="password" id="p1"></div>
    <div class="field"><label>Confirmar nova senha</label><input class="input" type="password" id="p2"></div></div>
    <div class="lock-err" id="pe"></div>
    <div class="actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-save>Alterar</button></div>`);
  m.querySelector('[data-close]').onclick = closeModal;
  m.querySelector('[data-save]').onclick = async () => {
    const e = m.querySelector('#pe'), p0 = m.querySelector('#p0').value, p1 = m.querySelector('#p1').value;
    if (p1.length < 6) return e.textContent = 'Use pelo menos 6 caracteres.';
    if (p1 !== m.querySelector('#p2').value) return e.textContent = 'As senhas não conferem.';
    try { await decryptObj(await deriveKey(p0, META.salt, META.iter), await DB.get('data')); } catch { return e.textContent = 'Senha atual incorreta.'; }
    const meta = { v: 1, salt: b64(crypto.getRandomValues(new Uint8Array(16))), iter: PBKDF2_ITER };
    const k = await deriveKey(p1, meta.salt, meta.iter);
    await DB.set('data', await encryptObj(k, S)); await DB.set('meta', meta);
    META = meta; KEY = k; closeModal(); toast('Senha alterada'); scheduleSync(500);
  };
}
function download(name, text, type = 'application/json') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
async function doBackup() {
  S.settings.lastBackup = todayStr(); await save();
  download(`minhas-contas-backup-${todayStr()}.json`, JSON.stringify({ formato: 'minhas-contas/backup', versao: 1, criado: new Date().toISOString(), meta: META, data: await DB.get('data') }));
}
async function doRestore(file) {
  let b; try { b = JSON.parse(await file.text()); } catch { return toast('Arquivo de backup inválido'); }
  if (b.formato !== 'minhas-contas/backup' || !b.meta || !b.data) return toast('Arquivo de backup inválido');
  const m = openModal(`<h2>Restaurar backup</h2><p>Os dados atuais serão <b>substituídos</b> pelos do backup de ${fmtDate((b.criado || '').slice(0, 10))}. Digite a senha usada quando o backup foi feito.</p>
    <div class="field"><label>Senha do backup</label><input class="input" type="password" id="rp"></div><div class="lock-err" id="re"></div>
    <div class="actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-clay" data-save>Restaurar</button></div>`);
  m.querySelector('[data-close]').onclick = closeModal;
  m.querySelector('[data-save]').onclick = async () => {
    try {
      const k = await deriveKey(m.querySelector('#rp').value, b.meta.salt, b.meta.iter);
      const data = await decryptObj(k, b.data);
      await DB.set('meta', b.meta); await DB.set('data', b.data);
      META = b.meta; KEY = k; const keep = S.settings.sync; S = data; if (keep) S.settings.sync = keep; migrate(); snap = null; stampChanges(); await DB.set('syncState', {}); closeModal(); scheduleSync(500); renderView(); toast('Backup restaurado. Use a senha do backup a partir de agora.');
    } catch { m.querySelector('#re').textContent = 'Senha incorreta para este backup.'; }
  };
}

/* =========================================================
   EVENTOS GLOBAIS
   ========================================================= */
document.addEventListener('click', async e => {
  if (S && UI.hide && e.target.closest('.kpi, .day-tot, .cc .tot')) { UI.hide = false; return renderView(); }
  const nav = e.target.closest('[data-nav]'); if (nav && S) { closeModal(); return go(nav.dataset.nav); }
  const fm = e.target.closest('[data-fmode]'); if (fm) { UI.f.mode = fm.dataset.fmode; return renderView(); }
  const rt = e.target.closest('[data-rtab]'); if (rt) { UI.rep.tab = rt.dataset.rtab; return renderView(); }
  const b = e.target.closest('[data-act]'); if (!b || !S) return;
  const a = b.dataset.act, id = b.dataset.id;
  switch (a) {
    case 'lock': return lock();
    case 'toggleHide': UI.hide = !UI.hide; return renderView();
    case 'month': UI.month = addMonths(UI.month, +b.dataset.d); UI.f.month = UI.month; return renderView();
    case 'newTx': return txModal(null, b.dataset.kind);
    case 'editTx': return txModal(S.tx.find(t => t.id === id));
    case 'payTx': { const t = S.tx.find(t => t.id === id); t.paid = !t.paid; t.paidOn = t.paid ? todayStr() : undefined; await save(); return renderView(); }
    case 'payInv': togglePaidInvoice(b.dataset.card, b.dataset.ym); await save(); return renderView();
    case 'opening': return openingModal(b.dataset.ym);
    case 'invoice': return invoiceModal(b.dataset.card, b.dataset.ym);
    case 'clearF': UI.f = defaultFilters(); return renderView();
    case 'expTx': UI.exporting = true; try { return exportTx(b.dataset.fmt); } finally { UI.exporting = false; }
    case 'expRep': UI.exporting = true; try { const D = reportData(); return exportTable(D, b.dataset.fmt, 'relatorio-' + UI.rep.tab + '-' + todayStr()); } finally { UI.exporting = false; }
    case 'newCard': return cardModal();
    case 'editCard': return cardModal(cardById(id));
    case 'csvModel': return download('modelo-importacao.csv', '\uFEFFdata;descricao;valor;categoria;portador;parcela;parcelas;centro_custo;vencimento\n28/11/2026;Loja Exemplo;52,68;Vestuário;Titular;1;3;Mãe;07/12/2026\n', 'text/csv');
    case 'impPaste': { const v = $('#impText').value.trim(); if (!v) return toast('Cole o texto primeiro'); return importText(v, 'dados colados'); }
    case 'impCancel': UI.imp = null; return renderView();
    case 'impGo': return UI.imp.type === 'extrato' ? doImportExtrato() : doImport();
    case 'syncSetup': return syncSetupModal();
    case 'syncNow': return syncNow();
    case 'syncOff': if (!await confirmBox('Desligar a sincronização neste aparelho? Os dados continuam aqui e na nuvem.', 'Desligar', false)) return; delete S.settings.sync; await save(); setSync('off'); return renderView();
    case 'newCc': return ccModal();
    case 'editCc': return ccModal(S.costCenters.find(c => c.id === id));
    case 'newCat': return catModal();
    case 'editCat': return catModal(S.categories.find(c => c.id === id));
    case 'chPass': return passModal();
    case 'backup': return doBackup();
    case 'wipe':
      if (!await confirmBox('Apagar <b>todos</b> os cartões, lançamentos e a senha deste tablet? Faça um backup antes. Isso não pode ser desfeito.', 'Apagar tudo')) return;
      await DB.clear(); S = null; KEY = null; META = null; return renderLock(true);
  }
});
document.addEventListener('change', async e => {
  const t = e.target; if (!S) return;
  if (t.dataset.f !== undefined) { UI.f[t.dataset.f] = t.value; if (t.dataset.f === 'card') UI.f.holder = ''; if (t.dataset.f === 'month' && t.value) UI.month = t.value; return renderView(); }
  if (t.dataset.rf) { UI.rep[t.dataset.rf] = t.value || UI.rep[t.dataset.rf]; return renderView(); }
  if (t.id === 'impFile' && t.files[0]) return handleImportFile(t.files[0]);
  if (t.id === 'restoreFile' && t.files[0]) return doRestore(t.files[0]);
  if (t.id === 'hideOnOpen') { S.settings.hideOnOpen = t.checked; await save(); return toast(t.checked ? 'Valores começarão ocultos' : 'Valores começarão visíveis'); }
  if (t.id === 'autoLock') { S.settings.autoLock = +t.value; await save(); return toast('Preferência salva'); }
  if (t.id === 'impCard') { UI.imp.cardId = t.value; classifyImport(); return renderView(); }
  if (t.id === 'impPaid') { UI.imp.markPaid = t.checked; return renderView(); }
  if (t.id === 'impDefCc') { UI.imp.defCc = t.value; classifyImport(); return renderView(); }
  if (t.id === 'impAll') { UI.imp.items.forEach(x => x.on = t.checked); return renderView(); }
  if (t.dataset.ion) { UI.imp.items[+t.dataset.ion].on = t.checked; return renderView(); }
  if (t.dataset.icat && UI.imp.type === 'extrato') { UI.imp.items[+t.dataset.icat].cat = t.value; return; }
  if (t.dataset.icat) {
    // aplica a categoria a todas as parcelas da mesma compra
    const it = UI.imp.items[+t.dataset.icat], gk = x => [x.date, keyDesc(x.desc), x.insts].join('|');
    UI.imp.items.forEach(x => { if (x === it || (it.insts > 1 && gk(x) === gk(it))) { x.cat = t.value; x.catTouched = true; } });
    classifyImport(); return renderView();
  }
  if (t.id === 'extOpen') { UI.imp.useOpening = t.checked; return renderView(); }
  if (t.dataset.icc && UI.imp.type === 'extrato') { UI.imp.items[+t.dataset.icc].cc = t.value; return; }
  if (t.dataset.icc) {
    // aplica o centro de custo a todas as parcelas da mesma compra
    const it = UI.imp.items[+t.dataset.icc], gk = x => [x.date, keyDesc(x.desc), x.insts].join('|');
    UI.imp.items.forEach(x => { if (x === it || (it.insts > 1 && gk(x) === gk(it))) { x.cc = t.value; x.ccTouched = true; } });
    classifyImport(); return renderView();
  }
});
document.addEventListener('input', e => { if (e.target.matches('[data-fq]') && S) { UI.f.q = e.target.value; renderTxTable(); } });
document.addEventListener('dragover', e => { if (e.target.closest?.('#drop')) { e.preventDefault(); $('#drop').classList.add('over'); } });
document.addEventListener('drop', e => { if (e.target.closest?.('#drop')) { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleImportFile(f); } });

/* =========================================================
   INÍCIO
   ========================================================= */
(async function start() {
  try { await DB.open(); META = await DB.get('meta'); }
  catch (e) { $('#root').innerHTML = `<div class="lock"><div class="lock-card"><h1>Erro</h1><p>Não foi possível abrir o armazenamento do navegador: ${esc(e.message)}</p></div></div>`; return; }
  renderLock(!META);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const hadSW = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => { });
    // versão nova instalada: recarrega sozinho se ainda estiver na tela de senha; senão avisa
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadSW) return; if (!S) location.reload(); else toast('App atualizado: bloqueie e abra de novo para usar a versão nova'); });
  }
})();
