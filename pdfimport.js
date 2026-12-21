/* Leitura de faturas de cartão e extratos bancários direto do PDF, no próprio aparelho.
   Nada é enviado para fora: o texto é extraído com o pdf.js e interpretado aqui.
   Resultado: o mesmo formato usado na importação ("minhas-contas/fatura" ou "minhas-contas/extrato"). */
(function (root) {
  const N = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const MONEY = /^(?:R\$\s?)?[-−–]?\s?(?:R\$\s?)?\d{1,3}(?:\.\d{3})*,\d{2}\s?[-−–DC]?$/;
  const DM = /^(\d{2})\/(\d{2})$/, DMY = /^(\d{2})\/(\d{2})\/(\d{2,4})$/;
  const MES = { JAN: 1, FEV: 2, MAR: 3, ABR: 4, MAI: 5, JUN: 6, JUL: 7, AGO: 8, SET: 9, OUT: 10, NOV: 11, DEZ: 12 };
  const DMES = /^(\d{1,2}) ?(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)$/;
  const p2 = n => String(n).padStart(2, '0');
  const money = s => { s = String(s).replace(/R\$|\s/g, ''); const neg = /[-−–D]/.test(s.replace(/\d|[.,]/g, '')); const v = Math.round(parseFloat(s.replace(/[^\d,]/g, '').replace(',', '.')) * 100) / 100; return neg ? -v : v; };
  const iso = (d, m, y) => `${y}-${p2(m)}-${p2(d)}`;
  const isoBR = s => { const m = String(s).match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? iso(m[1], m[2], m[3]) : ''; };
  const SMALL = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o']);
  const title = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim().split(' ').map((w, i) => i && SMALL.has(w) ? w : w.replace(/^\p{L}/u, c => c.toUpperCase()).replace(/-(\p{L})/gu, (m, c) => '-' + c.toUpperCase())).join(' ');

  /** Extrai as linhas do PDF: cada linha é uma lista de "pedaços" com posição x. */
  async function extractRows(pdf) {
    const rows = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p), tc = await page.getTextContent(), pr = [];
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) continue;
        const x = it.transform[4], y = it.transform[5];
        let r = pr.find(r => Math.abs(r.y - y) < 2.5); if (!r) pr.push(r = { y, its: [] });
        r.its.push({ x, w: it.width || 0, s: it.str });
      }
      pr.sort((a, b) => b.y - a.y);
      for (const r of pr) {
        r.its.sort((a, b) => a.x - b.x);
        const toks = [];
        for (const it of r.its) {
          const last = toks[toks.length - 1];
          if (last && it.x - last.end < 1.6) { last.s += (it.x - last.end > 0.8 && !/\s$/.test(last.s) ? ' ' : '') + it.s; last.end = Math.max(last.end, it.x + it.w); }
          else toks.push({ x: it.x, end: it.x + it.w, s: it.s });
        }
        const t = toks.map(t => ({ x: t.x, s: t.s.replace(/\s+/g, ' ').trim() })).filter(t => t.s);
        if (t.length) rows.push({ page: p, t, text: N(t.map(x => x.s).join(' ')) });
      }
    }
    return rows;
  }

  const full = rows => rows.map(r => r.text).join('\n');
  function kindOf(rows) {
    const T = full(rows);
    const stmtRows = rows.filter(r => DMY.test(r.t[0].s) && r.t.some(x => MONEY.test(x.s))).length;
    if (/EXTRATO|SALDO ANTERIOR|SALDO DO DIA|CONTA CORRENTE/.test(T) && stmtRows >= 1 && !/TOTAL DESTA FATURA|LIMITE TOTAL DE CREDITO/.test(T)) return 'extrato';
    if (/FATURA|CARTAO|ESTABELECIMENTO/.test(T)) return 'fatura';
    return stmtRows ? 'extrato' : 'fatura';
  }
  const BANKS = [['ITAU', 'Itaú'], ['HIPERCARD', 'Hipercard'], ['NUBANK', 'Nubank'], ['NU PAGAMENTOS', 'Nubank'], ['BRADESCO', 'Bradesco'], ['SANTANDER', 'Santander'], ['CAIXA', 'Caixa'], ['BANCO DO BRASIL', 'Banco do Brasil'], ['OUROCARD', 'Banco do Brasil'], ['INTER', 'Inter'], ['C6', 'C6 Bank'], ['PICPAY', 'PicPay'], ['MERCADO PAGO', 'Mercado Pago'], ['SICOOB', 'Sicoob'], ['SICREDI', 'Sicredi'], ['NEON', 'Neon'], ['PAN', 'Banco Pan'], ['XP', 'XP']];
  const bankOf = T => (BANKS.find(([k]) => new RegExp('\\b' + k + '\\b').test(T)) || [])[1] || '';

  /* Dicas de categoria: palavras que aparecem na descrição ou na linha de baixo (Itaú mostra o ramo da loja). */
  const HINTS = [
    [/MERCADO ?LIVRE|MAGALU|MAGAZINE ?LU|AMERICANAS|SHOPEE|TIKTOK|ALIEXPRESS/, 'Compras diversas'],
    [/POSTO|COMBUST|SHELL|IPIRANGA|PETROBRAS|\bBR\b.*DISTRIB|ESTACIONA|UBER|99 ?APP|99POP|PEDAGIO|SEM PARAR|VEICULO|AUTO ?PECA/, 'Transporte/Combustível'],
    [/FARMA|DROGA|PAGUE MENOS|RAIA|PANVEL|SAUDE|HOSPITAL|CLINICA|LABORAT|ODONTO|MEDIC|OTICA/, 'Saúde/Farmácia'],
    [/SUPERMERC|MERCADO|MERCEARIA|ATACAD|ASSAI|CARREFOUR|ATAKAREJO|HIPER|HORTIFRUT|PADARIA|ACOUGUE/, 'Mercado'],
    [/RESTAUR|LANCH|IFOOD|PIZZ|BURGER|LANCHONETE|CAFE|SORVET|ALIMENTA|BAR\b|CHURRASC|DELIVERY/, 'Alimentação'],
    [/VESTU|MODA|CALCAD|RENNER|RIACHUELO|C ?& ?A\b|HERING|ZARA|SHEIN|TENIS|ROUPA|BOUTIQUE/, 'Vestuário'],
    [/NETFLIX|SPOTIFY|DISNEY|PRIME VIDEO|AMAZON PRIME|HBO|MAX\b|GLOBOPLAY|YOUTUBE|DEEZER|APPLE ?\.? ?COM|GOOGLE ?PLAY|ICLOUD|ASSINAT|PARAMOUNT|CLAUDE|OPENAI|CHATGPT/, 'Assinaturas'],
    [/VIVO|CLARO|\bTIM\b|\bOI\b|COELBA|NEOENERGIA|ENERGIA|EMBASA|SANEAMENTO|AGUA|INTERNET|TELEFON|ENEL|CEMIG|SABESP|LIGHT\b|NET\b/, 'Contas (luz, água, internet)'],
    [/ESCOLA|COLEGIO|FACULD|CURSO|UNIVERSI|LIVRARIA|EDUCA|MENSALIDADE ESC/, 'Educação'],
    [/CINEMA|INGRESSO|SHOW|TEATRO|LAZER|DIVERS|HOBBY|LOTERI|CAIXA ECONOMICA|PARQUE|CLUBE/, 'Lazer'],
    [/HOTEL|POUSADA|AIRBNB|BOOKING|DECOLAR|LATAM|GOL\b|AZUL\b|PASSAGEM|TURISMO|VIAGEM|RODOVIARIA/, 'Viagem'],
    [/PET\b|PETZ|COBASI|VETERIN|RACAO/, 'Pets'],
    [/ALUGUEL|CONDOMIN|IPTU|MORADIA|CONSTRU|MATERIAL DE CONSTR|LEROY|HOME ?CENTER/, 'Moradia']
  ];
  const hintCat = (...ss) => { const s = N(ss.join(' ')); const h = HINTS.find(([re]) => re.test(s)); return h ? h[1] : ''; };

  /* ---------- FATURA DO CARTÃO ---------- */
  function parseFatura(rows) {
    const T = full(rows);
    const due = isoBR((T.match(/VENCIMENTO[^\d\n]{0,30}(\d{2}\/\d{2}\/\d{4})/) || [])[1] || '');
    const closing = isoBR((T.match(/FECHAMENTO[^\d\n]{0,30}(\d{2}\/\d{2}\/\d{4})/) || [])[1] || '');
    const totalM = T.match(/TOTAL DESTA FATURA[^\d\n]{0,20}(?:R\$ ?)?([\d.]+,\d{2})/) || T.match(/TOTAL DA FATURA(?! ANTERIOR)[^\d\n]{0,20}(?:R\$ ?)?([\d.]+,\d{2})/) || T.match(/O TOTAL DA SUA FATURA[^\n]*\n[^\n]*R\$ ?([\d.]+,\d{2})/);
    const limM = T.match(/LIMITE TOTAL DE CREDITO[^\d\n]{0,20}(?:R\$ ?)?([\d.]+,\d{2})/) || T.match(/LIMITE TOTAL[^\d\n]{0,20}(?:R\$ ?)?([\d.]+,\d{2})/);
    const finM = T.match(/\d{4}[.\s*X]+X{2,4}[.\s*X]+(\d{4})/) || T.match(/FINAL[:\s]+(\d{4})/) || T.match(/X{4}[.\s]?(\d{4})/);
    const nameM = T.match(/\b(PLATINUM|GOLD|BLACK|INFINITE|SIGNATURE|INTERNATIONAL|NANQUIM|GRAFITE|ULTRAVIOLETA|CLICK|UNIQUE|PERSONNALITE)\b/);
    const titM = rows.find(r => /^TITULAR/.test(r.text));
    const bank = bankOf(T), last4 = finM ? finM[1] : '';
    const dy = due ? +due.slice(0, 4) : new Date().getFullYear(), dmo = due ? +due.slice(5, 7) : new Date().getMonth() + 1;
    const yearFor = mo => mo > dmo + 1 ? dy - 1 : dy;
    const out = [], nextOut = []; let skip = false, holder = titM ? titM.t.slice(1).map(x => x.s).join(' ') : '', holderFinal = last4, lastTx = null;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i], t = r.t;
      if (/PROXIMAS FATURAS|PROXIMOS MESES|PARCELAS? FUTURAS|LANCAMENTOS FUTUROS/.test(r.text)) { skip = true; lastTx = null; continue; }
      if (/^LANCAMENTOS[: ]|LANCAMENTOS NACIONAIS|LANCAMENTOS INTERNACIONAIS|DESPESAS DO MES|TRANSACOES/.test(r.text) && !/PROXIM/.test(r.text)) skip = false;
      // nome do portador antes do cabeçalho DATA/ESTABELECIMENTO (cartões adicionais)
      const next = rows[i + 1];
      if (next && /^DATA\b/.test(next.text) && /^[A-Z ]{6,}(\(?FINAL \d{4}\)?)?/.test(r.text) && !/\d{2}\/\d{2}/.test(r.text)) {
        holder = title(t[0].s.replace(/\(?final.*$/i, '')); const f = r.text.match(/FINAL (\d{4})/); holderFinal = f ? f[1] : last4; lastTx = null; continue;
      }
      const target = skip ? nextOut : out;
      let found = false;
      for (let k = 0; k < t.length; k++) {
        let d = null; const s = N(t[k].s);
        let m = s.match(DM); if (m) d = { d: +m[1], m: +m[2] };
        if (!d && (m = s.match(DMES))) d = { d: +m[1], m: MES[m[2]] };
        if (!d && (m = s.match(DMY))) d = { d: +m[1], m: +m[2], y: +(m[3].length === 2 ? '20' + m[3] : m[3]) };
        if (!d || d.m < 1 || d.m > 12 || d.d < 1 || d.d > 31) continue;
        const desc = []; let j = k + 1, val = null;
        for (; j < t.length; j++) { if (MONEY.test(t[j].s)) { val = money(t[j].s); break; } if (DM.test(t[j].s) && desc.length) break; desc.push(t[j].s); }
        if (val === null || !desc.length) continue;
        let ds = desc.join(' ').replace(/\s+/g, ' ').trim(); let inst = 1, insts = 1;
        const pm = ds.match(/\b(?:PARC(?:ELA)?\.?\s*)?(\d{1,2})\s*(?:\/|DE)\s*(\d{1,2})\s*$/i);
        if (pm && +pm[2] > 1 && +pm[1] <= +pm[2]) { inst = +pm[1]; insts = +pm[2]; ds = ds.slice(0, pm.index).trim(); }
        const nd = N(ds);
        if (val < 0 && /PAGAMENTO|PAGTO|PAG FATURA|DEB AUTOM|CREDITO EM CONTA/.test(nd)) { k = j; continue; }
        if (/^(TOTAL|SUBTOTAL|SALDO)/.test(nd)) { k = j; continue; }
        lastTx = { data: iso(d.d, d.m, d.y || yearFor(d.m)), descricao: title(ds), valor: val, parcela: inst, parcelas: insts, portador: holder, final: holderFinal, _x: t[k + 1] ? t[k + 1].x : 0, _hint: '' };
        target.push(lastTx); found = true; k = j;
        if (skip) lastTx = null;
      }
      // linha de baixo com o ramo da loja (ex.: "vestuário Alagoinhas")
      if (!found && lastTx && t.length && Math.abs(t[0].x - lastTx._x) < 4 && !MONEY.test(t[0].s)) { lastTx._hint = t[0].s; lastTx = null; }
      else if (!found) lastTx = null;
    }
    for (const x of out) { x.categoria = hintCat(x.descricao, x._hint); delete x._x; delete x._hint; }
    // parcelas futuras: valor da seção "próximas faturas" quando existir, senão o mesmo da parcela atual
    const kd = s => N(s).replace(/[^A-Z0-9]/g, '');
    const addM = (isoD, k) => { const [y, m, d] = isoD.split('-').map(Number); const t = new Date(y, m - 1 + k, 1); const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); return iso(Math.min(d, last), t.getMonth() + 1, t.getFullYear()); };
    for (const x of out.slice()) {
      if (x.parcelas <= x.parcela || !due) continue;
      const nx = nextOut.find(n => kd(n.descricao) === kd(x.descricao) && n.data === x.data && n.parcelas === x.parcelas);
      for (let k = x.parcela + 1; k <= x.parcelas; k++)
        out.push({ ...x, parcela: k, valor: nx ? nx.valor : x.valor, vencimento: addM(due, k - x.parcela) });
      x.vencimento = due;
    }
    return {
      formato: 'minhas-contas/fatura', versao: 1, origem: 'pdf',
      cartao: { nome: [bank, nameM ? title(nameM[1]) : ''].filter(Boolean).join(' ') || 'Cartão', banco: bank, final: last4, titular: holder, fechamento: closing ? +closing.slice(8) : undefined, vencimento: due ? +due.slice(8) : undefined, limite: limM ? money(limM[1]) : undefined },
      fatura: { vencimento: due, total: totalM ? money(totalM[1]) : undefined },
      lancamentos: out
    };
  }

  /* ---------- EXTRATO DA CONTA ---------- */
  function stmtDesc(type, desc) {
    const nt = N(type), d = title(String(desc || '').replace(/\b\d{6,}\b/g, ''));
    if (/PIX/.test(nt) && /QR/.test(nt)) return 'Pix QR Code - ' + d;
    if (/PIX/.test(nt) && /ENVIAD|TRANSF|PAGAMENTO/.test(nt)) return 'Pix enviado - ' + d;
    if (/PIX/.test(nt) && /RECEB/.test(nt)) return 'Pix recebido - ' + d;
    if (/DEBITO AUTOMATICO|DEB AUTOM/.test(nt)) return d.replace(/^Da /, '') + ' (débito automático)';
    if (!type) return d; if (!desc) return title(type);
    return title(type) + ' - ' + d;
  }
  function parseExtrato(rows) {
    const T = full(rows);
    const per = T.match(/(\d{2}\/\d{2}\/\d{4})\s*(?:ATE|A|-)\s*(\d{2}\/\d{2}\/\d{4})/);
    const de = per ? isoBR(per[1]) : '', ate = per ? isoBR(per[2]) : '';
    const contaM = T.match(/CONTA:?\s*([\d.-]{4,})/), bank = bankOf(T);
    const tx = [], bals = []; let future = false, last = null, typeX = null, descX = null;
    for (const r of rows) {
      const t = r.t;
      if (/FUTUR|AGENDAD|PROGRAMAD/.test(r.text) && !DMY.test(t[0].s)) { future = true; last = null; continue; }
      if (/^(LANCAMENTOS|MOVIMENTACOES|MOVIMENTACAO|EXTRATO DO PERIODO|HISTORICO)$/.test(r.text)) { future = false; last = null; continue; }
      if (/^DATA\b/.test(r.text) && /DESCRI|HISTORICO|LANCAMENTO/.test(r.text)) {
        const ty = t.find(x => /LANCAMENTO|HISTORICO/.test(N(x.s))), de2 = t.find(x => /DESCRI/.test(N(x.s)));
        typeX = ty && de2 ? ty.x : null; descX = de2 ? de2.x : ty ? ty.x : null; last = null; continue;
      }
      const dm = t[0].s.match(DMY);
      if (dm) {
        const date = iso(dm[1], dm[2], dm[3].length === 2 ? '20' + dm[3] : dm[3]);
        const texts = t.slice(1).filter(x => !MONEY.test(x.s)), moneys = t.slice(1).filter(x => MONEY.test(x.s));
        const txt = N(texts.map(x => x.s).join(' '));
        if (!moneys.length) { last = null; continue; }
        if (!texts.length || /SALDO|S A L D O/.test(txt)) { bals.push({ date, v: money(moneys[moneys.length - 1].s) }); last = null; continue; }
        let type = '', desc = '';
        for (const x of texts) { if (typeX !== null && descX !== null && x.x < descX - 5) type += ' ' + x.s; else desc += ' ' + x.s; }
        last = { date, type: type.trim(), desc: desc.trim(), v: money(moneys[0].s), future };
        tx.push(last); continue;
      }
      // continuação da descrição na linha de baixo
      if (last && !t.some(x => MONEY.test(x.s))) {
        for (const x of t) { if (typeX !== null && descX !== null && x.x < descX - 5) last.type += ' ' + x.s; else last.desc += ' ' + x.s; }
        continue;
      }
      last = null;
    }
    const before = bals.filter(b => de && b.date < de).sort((a, b) => a.date < b.date ? -1 : 1).pop();
    const lanc = tx.map(x => {
      const all = N(x.type + ' ' + x.desc), v = x.v;
      let tipo = v < 0 ? 'despesa' : 'receita', forma = 'pix', obs = '';
      if (/PIX/.test(all)) forma = 'pix';
      else if (/DEBITO AUTOMATICO|DEB AUTOM|DEBITO EM CONTA|TARIFA|DEB\.? /.test(all)) forma = 'debito';
      else if (/BOLETO|PAGTO TITULO|PAG TITULO|PAGAMENTO DE TITULO|COBRANCA/.test(all)) forma = 'boleto';
      else if (/TED|DOC\b|TRANSF|TEF/.test(all)) forma = 'transferencia';
      else if (/SAQUE/.test(all)) forma = 'dinheiro';
      else if (/COMPRA (NO )?DEBITO|CARTAO DE DEBITO|DEBITO VISA|DEBITO MASTER|ELO DEBITO/.test(all)) forma = 'debito';
      else if (v > 0) forma = 'transferencia';
      if (v < 0 && /FATURA|CARTAO DE CREDITO|HIPERCARD|CREDICARD|NUBANK|PAG(AMENTO)? CARTAO/.test(all) && !/PIX/.test(N(x.type))) tipo = 'fatura';
      if (/APLIC|RESGATE|COFRINHO|INVEST|POUPANCA|CDB|RENDIMENTO|CAIXINHA/.test(all)) { tipo = 'ignorar'; obs = 'Aplicação/resgate: não é despesa nem receita'; }
      const o = { data: x.date, descricao: stmtDesc(x.type, x.desc), valor: v, tipo, forma, categoria: tipo === 'despesa' ? hintCat(x.desc) : '' };
      if (x.future) o.agendado = true; if (obs) o.obs = obs;
      return o;
    });
    return { formato: 'minhas-contas/extrato', versao: 1, origem: 'pdf', conta: { banco: [bank, contaM ? 'Conta ' + contaM[1] : ''].filter(Boolean).join(' - ') }, periodo: { de: de || (lanc[0] || {}).data, ate }, saldo_inicial: before ? before.v : null, lancamentos: lanc };
  }

  /* ---------- FATURA SANTANDER (detalhamento em duas colunas lado a lado) ---------- */
  const isSantander = rows => { const T = full(rows); return /SANTANDER/.test(T) && /DETALHAMENTO DA FATURA/.test(T); };
  function parseSantander(rows) {
    const T = full(rows);
    // cabeçalho: "Total a Pagar  Vencimento  Seu limite é" e, na linha de baixo, os valores
    let due = '', total, limit;
    const hi = rows.findIndex(r => /TOTAL A PAGAR/.test(r.text) && /VENCIMENTO/.test(r.text));
    if (hi >= 0) for (const r of rows.slice(hi + 1, hi + 4)) {
      const d = r.t.find(x => DMY.test(x.s) && x.s.length === 10), ms = r.t.filter(x => MONEY.test(x.s));
      if (d && ms.length) { due = isoBR(d.s); total = money(ms[0].s); if (ms.length > 1) limit = money(ms[ms.length - 1].s); break; }
    }
    if (!due) due = isoBR((T.match(/VENCIMENTO[^\d\n]{0,30}(\d{2}\/\d{2}\/\d{4})/) || [])[1] || '');
    const per = T.match(/ESTA FATURA[^\n]*?(\d{2})\/(\d{2})\/\d{2,4} A (\d{2})\/(\d{2})\/\d{2,4}/);
    const tit = T.match(/^@?\s*([A-Z ]+?) - \d{4} X{4} X{4} (\d{4})$/m);
    const prod = T.match(/CARTAO (SANTANDER[A-Z ]*)\n?(MASTERCARD|VISA|ELO|AMEX|AMERICAN EXPRESS)?/);
    const last4 = tit ? tit[2] : '';
    const dy = due ? +due.slice(0, 4) : new Date().getFullYear(), dmo = due ? +due.slice(5, 7) : new Date().getMonth() + 1;
    const yearFor = mo => mo > dmo + 1 ? dy - 1 : dy;
    // lê cada página do detalhamento coluna por coluna (esquerda inteira, depois direita)
    const start = rows.findIndex(r => /DETALHAMENTO DA FATURA/.test(r.text));
    const pages = [...new Set(rows.slice(start).map(r => r.page))];
    const out = []; let holder = tit ? title(tit[1]) : '', final = last4;
    for (const pg of pages) {
      const pr = rows.filter((r, i) => r.page === pg && i > start);
      for (const side of [0, 1]) {
        let credits = false;
        for (const r of pr) {
          const t = r.t.filter(x => side ? x.x >= 296 : x.x < 296); if (!t.length) continue;
          const tx = N(t.map(x => x.s).join(' '));
          if (/^RESUMO DA FATURA|^SALDO TOTAL CONSOLIDADO/.test(tx)) break;
          const h = tx.match(/^(@)?\s*([A-Z ]+?) - \d{4} X{4} X{4} (\d{4})$/);
          if (h) { holder = title(h[2]) + (h[1] ? ' (virtual)' : ''); final = h[3]; continue; }
          if (/^PAGAMENTO E DEMAIS CREDITOS/.test(tx)) { credits = true; continue; }
          if (/^(PARCELAMENTOS|DESPESAS)$/.test(tx)) { credits = false; continue; }
          let k = 0; while (k < t.length && /^[@\d]$/.test(t[k].s)) k++;   // ícone do cartão antes da data
          const m = t[k] && t[k].s.match(/^(\d{2})\/(\d{2})\s*(.*)$/); if (!m) continue;
          const desc = m[3] ? [m[3]] : []; let inst = 1, insts = 1, val = null;
          for (let j = k + 1; j < t.length; j++) {
            const s = t[j].s;
            if (MONEY.test(s)) { val = money(s); break; }
            const p = s.match(/^(\d{1,2})\/(\d{1,2})$/);
            if (p && desc.length && +p[2] > 1 && +p[1] <= +p[2]) { inst = +p[1]; insts = +p[2]; continue; }
            desc.push(s);
          }
          const ds = desc.join(' ').replace(/\s+/g, ' ').trim();
          if (val === null || !ds || +m[2] < 1 || +m[2] > 12) continue;
          if (credits && val < 0 && /PAGAMENTO|PAGTO/.test(N(ds))) continue;   // pagamento da fatura anterior
          out.push({ data: iso(+m[1], +m[2], yearFor(+m[2])), descricao: title(ds), valor: val, parcela: inst, parcelas: insts, portador: holder, final, categoria: hintCat(ds), vencimento: due });
        }
      }
    }
    return {
      formato: 'minhas-contas/fatura', versao: 1, origem: 'pdf',
      cartao: { nome: prod ? title(prod[1]).replace(/\b(\p{L}{2})\b/gu, (w, a) => /^Sx$/.test(a) ? 'SX' : a) + (prod[2] ? ' ' + title(prod[2]) : '') : 'Santander', banco: 'Santander', bandeira: prod && prod[2] ? title(prod[2]) : undefined, final: last4, titular: tit ? title(tit[1]) : '', fechamento: per ? +per[3] : undefined, vencimento: due ? +due.slice(8) : undefined, limite: limit },
      fatura: { vencimento: due, total },
      lancamentos: out
    };
  }

  /* ---------- FATURA MERCADO PAGO ("Detalhes de consumo", um bloco por cartão Visa/Master) ---------- */
  const isMercadoPago = rows => { const T = full(rows); return /MERCADO PAGO/.test(T) && /DETALHES DE CONSUMO/.test(T); };
  function parseMercadoPago(rows) {
    const T = full(rows);
    const due = isoBR((T.match(/VENCIMENTO:? (\d{2}\/\d{2}\/\d{4})/) || T.match(/VENCE EM[^\n]*\n[^\n]*?(\d{2}\/\d{2}\/\d{4})/) || [])[1] || '');
    const closing = isoBR((T.match(/FECHAMENTO DA FATURA (\d{2}\/\d{2}\/\d{4})/) || [])[1] || '');
    const p1 = rows.filter(r => r.page === 1);
    const totR = p1.filter(r => /^TOTAL R\$ ?[\d.]+,\d{2}$/.test(r.text)).pop();
    // valor logo abaixo de um rótulo (mesma coluna)
    const below = label => { const i = rows.findIndex(r => r.t.some(x => N(x.s) === label)); if (i < 0) return null; const x0 = rows[i].t.find(x => N(x.s) === label).x; const v = rows[i + 1] && rows[i + 1].t.find(x => Math.abs(x.x - x0) < 6 && MONEY.test(x.s)); return v ? money(v.s) : null; };
    const titular = p1.length && !/\d/.test(p1[0].text) ? title(p1[0].t.map(x => x.s).join(' ')) : '';
    const first = N(titular).split(' ')[0] || '';
    const dy = due ? +due.slice(0, 4) : new Date().getFullYear(), dmo = due ? +due.slice(5, 7) : new Date().getMonth() + 1;
    const yearFor = mo => mo > dmo + 1 ? dy - 1 : dy;
    const out = []; let final = '', inCard = false, last = null, firstFinal = '';
    for (const r of rows) {
      const cm = r.text.match(/^CARTAO (?:VISA|MASTERCARD|MASTER|ELO)?\s*\[[*\s]*(\d{4})\]/);
      if (cm) { final = cm[1]; firstFinal = firstFinal || final; inCard = true; last = null; continue; }
      if (/^MOVIMENTACOES NA FATURA/.test(r.text) || /^TOTAL\b/.test(r.text)) { inCard = /^TOTAL\b/.test(r.text) ? false : inCard; last = null; if (/^MOVIMENTACOES/.test(r.text)) inCard = false; continue; }
      if (!inCard) continue;
      const t = r.t, m = t[0].s.match(/^(\d{2})\/(\d{2})$/);
      // nome escrito à mão no PDF, na linha de baixo (ex.: "ALINE")
      if (!m) { if (last && t.length === 1 && /^[A-ZÀ-Ú][A-ZÀ-Ú ]{1,20}$/.test(t[0].s) && !/^(DATA|MOVIMENTA)/.test(N(t[0].s))) last.anotacao = t[0].s.trim(); last = null; continue; }
      let inst = 1, insts = 1, val = null; const desc = [], extra = [];
      for (const x of t.slice(1)) {
        const p = N(x.s).match(/^PARCELA (\d{1,2}) DE (\d{1,2})$/);
        if (p) { inst = +p[1]; insts = +p[2]; continue; }
        if (MONEY.test(x.s)) { val = money(x.s); continue; }
        (desc.length ? extra : desc).push(x.s);
      }
      if (val === null || !desc.length) { last = null; continue; }
      const ds = desc.join(' ');
      last = { data: iso(+m[1], +m[2], yearFor(+m[2])), descricao: title(ds), valor: val, parcela: inst, parcelas: insts, portador: titular, final, categoria: hintCat(ds), vencimento: due };
      if (extra.length && /^[A-ZÀ-Ú][A-ZÀ-Ú ]{1,20}$/.test(extra.join(' ').trim())) last.anotacao = extra.join(' ').trim();
      out.push(last);
    }
    for (const x of out) if (x.anotacao && first && N(x.anotacao) === first) x.anotacao_titular = true;
    return {
      formato: 'minhas-contas/fatura', versao: 1, origem: 'pdf',
      cartao: { nome: 'Mercado Pago', banco: 'Mercado Pago', final: firstFinal, titular, fechamento: closing ? +closing.slice(8) : undefined, vencimento: due ? +due.slice(8) : undefined, limite: below('LIMITE TOTAL') ?? undefined },
      fatura: { vencimento: due, total: totR ? money(totR.text.replace(/^TOTAL\s*/, '')) : undefined },
      lancamentos: out
    };
  }

  function toDoc(rows) { return kindOf(rows) === 'extrato' ? parseExtrato(rows) : isSantander(rows) ? parseSantander(rows) : isMercadoPago(rows) ? parseMercadoPago(rows) : parseFatura(rows); }
  const api = { extractRows, toDoc, parseFatura, parseSantander, parseMercadoPago, parseExtrato, kindOf, title };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PDFIMP = api;
})(typeof self !== 'undefined' ? self : this);
