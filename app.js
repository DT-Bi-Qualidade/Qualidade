/* Dashboard de Controle de Qualidade – Tapiocas alteradas
   App estático (sem backend): HTML + Tailwind + Chart.js + PapaParse + SheetJS */
(() => {
  'use strict';

  const CFG = window.APP_CONFIG;
  const LS_FONTES = 'qc_fontes_v1';
  const LS_ARQ = 'qc_arquivos_v1';
  const SS_SESSAO = 'qc_sessao';
  const POR_PAGINA = 25;

  const STATUS = ['Na Filial', 'Entrada Matriz', 'Em revisão', 'Revisado', 'Liberado', 'Reprocesso', 'Envio fecularia', 'Sem status'];
  // Cores por categoria (paleta categórica validada, ordem fixa)
  const STATUS_COR = {
    'Na Filial': '#f2a600',
    'Enviado para matriz': '#257de0',
    'Entrada Matriz': '#ee7fac',
    'Em revisão': '#00b894',
    'Revisado': '#64748b',
    'Liberado': '#008a17',
    'Reprocesso': '#f47230',
    'Envio fecularia': '#6a4ce2', // Filial → fecularia + Descarte (fécula tipo B) da revisão da Matriz
    'Sem status': '#94a3b8',
  };
  // cores por tipo de alteração (evitam o azul/laranja usados para as plantas)
  const TIPO_COR = { 'Cor': '#f2a600', 'Vazamento': '#6a4ce2', 'Estufado': '#ec4647', 'Odor': '#008a17', 'Cor/Vazamento': '#ee7fac' };
  const TIPO_COR_OUTROS = '#94a3b8';
  const COR_SERIE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
  const FONTES_DEF = [
    { key: 'filial', titulo: 'Filial', desc: 'Excel/CSV · aba "1.0"' },
    { key: 'matrizEntrada', titulo: 'Matriz – Entrada', desc: 'Google Planilhas · aba "Entrada"' },
    { key: 'matrizRevisao', titulo: 'Matriz – Revisão', desc: 'Google Planilhas · aba "Revisão"' },
  ];

  /* ---------------- utilidades ---------------- */
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const fmt = (n) => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const pct = (a, b) => (b ? ((a / b) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '—');
  const isoKey = (y, m, d) => (y > 1990 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)
    ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '';
  const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
  const fmtData = (k) => (isIso(k) ? `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : (k || '—'));
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const sum = (arr, f = (r) => r.qtd) => arr.reduce((a, r) => a + (f(r) || 0), 0);
  const loteKey = (l) => norm(l).replace(/ /g, '');
  const lsGet = (k, def) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

  function parseDate(v, mdy = false) {
    if (v === null || v === undefined || v === '') return '';
    if (v instanceof Date) {
      if (isNaN(v)) return '';
      const d = new Date(v.getTime() + 12 * 36e5); // corrige fuso/arredondamento do Excel
      return isoKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
    }
    if (typeof v === 'number') {
      if (v < 20000 || v > 80000) return '';
      const d = new Date(Math.round((v - 25569) * 864e5));
      return isoKey(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
    const s = String(v).trim();
    let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return isoKey(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) {
      let y = +m[3]; if (y < 100) y += 2000;
      return mdy ? isoKey(y, +m[1], +m[2]) : isoKey(y, +m[2], +m[1]);
    }
    if ((m = s.match(/^(\d{1,2})\/(\d{4})$/))) return isoKey(+m[2], +m[1], 1);
    if (/^\d{5}([.,]\d+)?$/.test(s)) return parseDate(parseFloat(s.replace(',', '.')));
    return '';
  }

  function parseNum(v, us = false) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    let s = String(v ?? '').trim().replace(/\s/g, '');
    if (!s) return 0;
    if (us) { const n = parseFloat(s.replace(/,/g, '').replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
    if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    else if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.includes(',')) s = s.replace(',', '.');
    const n = parseFloat(s.replace(/[^\d.-]/g, ''));
    return isFinite(n) ? n : 0;
  }

  // Planilhas do Google em localidade EUA exportam datas como mês/dia/ano e números como 1,234.5.
  function detectarFormatoEUA(rows, cols) {
    let mdy = 0, dmy = 0;
    rows.forEach((r) => cols.forEach((i) => {
      if (i < 0) return;
      const m = String(r[i] ?? '').trim().match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
      if (!m) return;
      if (+m[1] > 12 && +m[2] <= 12) dmy++;
      else if (+m[2] > 12 && +m[1] <= 12) mdy++;
    }));
    return mdy > dmy;
  }

  /* ---------------- normalização de categorias ---------------- */
  function normProblema(v) {
    const s = norm(v);
    if (!s) return 'Não informado';
    const cor = /\bcor\b/.test(s), vaz = s.includes('vaz');
    if (cor && vaz) return 'Cor/Vazamento';
    if (s.includes('estuf')) return 'Estufado';
    if (vaz) return 'Vazamento';
    if (cor) return 'Cor';
    return String(v).trim();
  }
  function normOrigem(v) {
    const s = norm(v);
    if (!s) return 'Não informado';
    if (s.includes('devol')) return 'Devolução';
    if (s.includes('export')) return 'Exportação';
    if (s.includes('estoq')) return 'Estoque';
    return String(v).trim();
  }
  function normPlanta(v) {
    const s = norm(v);
    if (!s) return 'Não informado';
    if (s.includes('filial')) return 'Filial';
    if (s.includes('matriz')) return 'Matriz';
    return String(v).trim();
  }
  function normStatusFilial(v) {
    const s = norm(v);
    if (!s) return ['Sem status', 'Sem status'];
    if (s.includes('fecul')) return ['Envio fecularia', 'Envio fecularia (Filial)']; // aceita erros de digitação como "Feculaira"
    // "Separado para revisão da matriz" (antes "Separado para devolução") ainda está na Filial: testar antes de "matriz"
    if (s.includes('separad') || s.includes('devol')) return ['Na Filial', 'Na Filial – Separado para revisão da Matriz'];
    if (s.includes('matriz')) return ['Enviado para matriz', 'Enviado para matriz'];
    if (s.includes('filial') || s.includes('estoq')) return ['Na Filial', 'Na Filial – Ainda no estoque'];
    return ['Sem status', String(v).trim()];
  }

  /* ---------------- leitura de planilhas ---------------- */
  // Converte AoA (array de arrays) em {headers, rows}, achando a linha de cabeçalho (a que tem "Lote")
  function aoaParaTabela(aoa) {
    let h = 0;
    for (let i = 0; i < Math.min(15, aoa.length); i++) {
      if ((aoa[i] || []).some((c) => norm(c).startsWith('lote'))) { h = i; break; }
    }
    const headers = (aoa[h] || []).map((c) => String(c ?? ''));
    const rows = aoa.slice(h + 1).filter((r) => r && r.some((c) => String(c ?? '').trim() !== ''));
    return { headers, rows };
  }
  // spec: [[campo, [candidatos...]], ...] — ordem importa (colunas já usadas não são reaproveitadas)
  function mapearColunas(headers, spec, nomeFonte) {
    const hn = headers.map(norm), usados = new Set(), idx = {};
    for (const [campo, cands] of spec) {
      idx[campo] = -1;
      for (const c of cands) {
        const i = hn.findIndex((h, j) => !usados.has(j) && h.includes(c));
        if (i >= 0) { idx[campo] = i; usados.add(i); break; }
      }
    }
    if (idx.lote < 0) throw new Error(`Coluna "Lote" não encontrada em ${nomeFonte}. Cabeçalhos lidos: ${headers.filter(Boolean).join(', ') || '(nenhum)'}`);
    return idx;
  }
  const cel = (row, i) => (i >= 0 ? row[i] : '');
  const txt = (row, i) => String(cel(row, i) ?? '').trim();

  function escolherAba(wb, aba) {
    const n = norm(aba);
    return wb.SheetNames.find((s) => norm(s) === n) || wb.SheetNames.find((s) => n && norm(s).includes(n)) || wb.SheetNames[0];
  }
  function lerWorkbook(buf, aba) {
    const wb = XLSX.read(buf, { type: 'array', cellDates: true });
    const aoaDe = (nome) => XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, raw: true, defval: '' });
    const n = norm(aba);
    const porNome = wb.SheetNames.find((s) => norm(s) === n) || wb.SheetNames.find((s) => n && norm(s).includes(n));
    if (porNome) return aoaDe(porNome);
    // aba renomeada: usa a primeira que tenha cabeçalho com "Lote" e "Quantidade" (ou "Liberado", na Revisão)
    for (const nome of wb.SheetNames) {
      const aoa = aoaDe(nome);
      const ok = aoa.slice(0, 15).some((r) => { const h = r.map(norm); return h.some((c) => /^lote( |$)/.test(c)) && h.some((c) => c.startsWith('quantidade') || c.startsWith('liberado')); });
      if (ok) return aoa;
    }
    return aoaDe(escolherAba(wb, aba));
  }
  function lerCsvTexto(texto) {
    return Papa.parse(texto.replace(/^﻿/, ''), { skipEmptyLines: true }).data;
  }
  function urlParaCsv(url, aba) {
    const u = url.trim();
    if (/\/spreadsheets\/d\/e\//.test(u)) {
      if (/pubhtml/.test(u)) {
        const x = new URL(u); x.pathname = x.pathname.replace('pubhtml', 'pub'); x.searchParams.set('output', 'csv'); return x.toString();
      }
      return u;
    }
    const m = u.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    const g = u.match(/[#?&]gid=(\d+)/);
    if (m && g && !/output=csv|tqx=out:csv|format=csv/.test(u)) {
      return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${g[1]}`;
    }
    if (m && !/output=csv|tqx=out:csv|format=csv/.test(u)) {
      return `https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(aba || '')}`;
    }
    return u;
  }
  async function buscarUrl(url, aba) {
    let resp;
    try {
      let alvo = urlParaCsv(url, aba);
      if (!/^https?:/i.test(alvo)) alvo += (alvo.includes('?') ? '&' : '?') + 'v=' + Date.now(); // arquivo do próprio site: evita cache
      resp = await fetch(alvo, { cache: 'no-store' });
    } catch (e) {
      if (/sharepoint\.com|onedrive|1drv\.ms|office\.com|live\.com/i.test(url)) {
        throw new Error('links do SharePoint/OneDrive/Office 365 são privados e o navegador bloqueia a leitura pelo site. Em Fontes, apague esse link e use "Vincular arquivo do computador" (escolha o Excel na pasta sincronizada do SharePoint).');
      }
      throw new Error('não foi possível acessar o link. Verifique a internet e se a planilha está compartilhada como "Qualquer pessoa com o link – Leitor".');
    }
    if (!resp.ok) throw new Error(`HTTP ${resp.status} ao acessar o link`);
    const buf = await resp.arrayBuffer();
    const b = new Uint8Array(buf);
    if (b[0] === 0x50 && b[1] === 0x4b) return lerWorkbook(buf, aba); // .xlsx (zip)
    const texto = new TextDecoder('utf-8').decode(buf);
    if (/^\s*</.test(texto)) throw new Error('O link devolveu uma página da web, não dados. Publique a aba como CSV ou compartilhe como "Qualquer pessoa com o link".');
    return lerCsvTexto(texto);
  }
  async function lerArquivo(file, aba) {
    const buf = await file.arrayBuffer();
    if (/\.(csv|txt)$/i.test(file.name)) return lerCsvTexto(new TextDecoder('utf-8').decode(buf));
    return lerWorkbook(buf, aba);
  }
  // Para salvar no localStorage: datas viram texto ISO
  const aoaSerializavel = (aoa) => aoa.map((r) => r.map((c) => (c instanceof Date ? parseDate(c) : c)));

  /* ---------------- modelo unificado ---------------- */
  function processarFilial(aoa) {
    const { headers, rows } = aoaParaTabela(aoa);
    const ix = mapearColunas(headers, [
      ['fabricacao', ['fabricacao']],
      ['data', ['data de entrada', 'data entrada', 'entrada', 'data']],
      ['origem', ['de onde veio', 'motivo 1', 'motivo 01', 'origem']],
      ['problema', ['problema', 'motivo 2', 'motivo 02']],
      ['produto', ['marca', 'produto']],
      ['lote', ['lote']],
      ['qtd', ['quantidade', 'qtd', 'qtde']],
      ['planta', ['planta']],
      ['status', ['status do pallet', 'status', 'situacao', 'observacao']],
      ['obs', ['observacao', 'obs']],
    ], 'Filial');
    const us = detectarFormatoEUA(rows, [ix.data, ix.fabricacao]);
    return rows.map((r) => {
      const [status, statusDet] = normStatusFilial(cel(r, ix.status));
      const fab = cel(r, ix.fabricacao);
      return {
        fonte: 'Filial', tipo: 'entrada', tipoLabel: 'Entrada',
        data: parseDate(cel(r, ix.data), us),
        origem: normOrigem(cel(r, ix.origem)),
        produto: txt(r, ix.produto) || 'Não informado',
        lote: txt(r, ix.lote),
        fabricacao: parseDate(fab, us) || String(fab ?? '').trim(),
        qtd: parseNum(cel(r, ix.qtd), us),
        planta: normPlanta(cel(r, ix.planta)),
        problema: normProblema(cel(r, ix.problema)),
        status, statusDet,
        obs: txt(r, ix.obs),
      };
    }).filter((r) => r.lote || r.qtd);
  }

  function processarMatrizEntrada(aoa) {
    const { headers, rows } = aoaParaTabela(aoa);
    const ix = mapearColunas(headers, [
      ['fabricacao', ['fabricacao']],
      ['data', ['data de entrada', 'data entrada', 'entrada', 'data']],
      ['origem', ['motivo 01', 'motivo 1', 'de onde veio', 'origem']],
      ['problema', ['motivo 02', 'motivo 2', 'problema']],
      ['produto', ['produto', 'marca']],
      ['lote', ['lote']],
      ['qtd', ['quantidade', 'qtd', 'qtde']],
      ['planta', ['planta produtora', 'planta']],
      ['obs', ['observacao', 'obs']],
    ], 'Matriz – Entrada');
    const us = detectarFormatoEUA(rows, [ix.data, ix.fabricacao]);
    return rows.map((r) => {
      const fab = cel(r, ix.fabricacao);
      return {
        fonte: 'Matriz', tipo: 'entrada', tipoLabel: 'Entrada',
        data: parseDate(cel(r, ix.data), us),
        origem: normOrigem(cel(r, ix.origem)),
        produto: txt(r, ix.produto) || 'Não informado',
        lote: txt(r, ix.lote),
        fabricacao: parseDate(fab, us) || String(fab ?? '').trim(),
        qtd: parseNum(cel(r, ix.qtd), us),
        planta: normPlanta(cel(r, ix.planta)),
        problema: normProblema(cel(r, ix.problema)),
        status: 'Entrada Matriz', statusDet: 'Entrada na Matriz',
        obs: txt(r, ix.obs),
      };
    }).filter((r) => r.lote || r.qtd);
  }

  function processarMatrizRevisao(aoa) {
    const { headers, rows } = aoaParaTabela(aoa);
    const ix = mapearColunas(headers, [
      ['liberado', ['liberado']],
      ['reprocesso', ['reprocesso']],
      ['descarte', ['descarte']],
      ['soma', ['soma', 'revisada', 'total']],
      ['pessoas', ['pessoas']],
      ['data', ['data da revisao', 'data revisao', 'data']],
      ['produto', ['produto', 'marca']],
      ['lote', ['lote']],
      ['obs', ['observacao', 'obs']],
    ], 'Matriz – Revisão');
    const us = detectarFormatoEUA(rows, [ix.data]);
    const out = [];
    rows.forEach((r) => {
      const base = {
        fonte: 'Matriz', tipo: 'revisao', tipoLabel: 'Revisão',
        data: parseDate(cel(r, ix.data), us),
        produto: txt(r, ix.produto),
        lote: txt(r, ix.lote),
        fabricacao: '', origem: '', planta: '', problema: '',
        obs: txt(r, ix.obs),
        pessoas: parseNum(cel(r, ix.pessoas), us) || '',
      };
      if (!base.lote && !base.produto) return;
      const partes = [['Liberado', parseNum(cel(r, ix.liberado), us)], ['Reprocesso', parseNum(cel(r, ix.reprocesso), us)], ['Envio fecularia', parseNum(cel(r, ix.descarte), us)]];
      let algum = false;
      for (const [st, q] of partes) {
        if (q > 0) { algum = true; out.push({ ...base, qtd: q, status: st, statusDet: `Revisão – ${st === 'Liberado' ? 'Liberado p/ estoque' : st === 'Reprocesso' ? 'Reprocesso (produção)' : 'Envio fecularia (descarte, fécula B)'}` }); }
      }
      const soma = parseNum(cel(r, ix.soma), us);
      if (!algum && soma > 0) out.push({ ...base, qtd: soma, status: 'Revisado', statusDet: 'Revisado (sem destino)' });
    });
    return out;
  }

  // Junta as fontes. Pallets da Filial marcados "Enviado para matriz" são ignorados:
  // eles passam a contar quando a Matriz dá entrada (o lote pode mudar no caminho, então não cruzamos por lote).
  function consolidar(filial, mEnt, mRev) {
    filial = filial.filter((r) => r.status !== 'Enviado para matriz');

    // 2) Atributos para as linhas de revisão (por lote)
    const porLote = new Map();
    [...filial, ...mEnt].forEach((r) => { if (r.lote) porLote.set(loteKey(r.lote), r); }); // Matriz sobrescreve Filial
    mRev.forEach((r) => {
      const e = porLote.get(loteKey(r.lote));
      r.origem = e ? e.origem : 'Não informado';
      r.planta = e ? e.planta : 'Não informado';
      r.problema = e ? e.problema : 'Não informado';
      r.fabricacao = e ? e.fabricacao : '';
      if (!r.produto) r.produto = e ? e.produto : 'Não informado';
    });

    const todas = [...filial, ...mEnt, ...mRev];
    todas.forEach((r, i) => {
      r.id = i;
      r._busca = norm([r.fonte, r.tipoLabel, fmtData(r.data), r.origem, r.produto, r.lote, fmtData(r.fabricacao), r.qtd, r.planta, r.problema, r.statusDet, r.obs].join(' '));
    });
    return todas;
  }

  /* ---------------- dados de exemplo ---------------- */
  function gerarExemplo() {
    let s = 20261;
    const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    const pick = (a, w) => {
      if (!w) return a[Math.floor(rnd() * a.length)];
      let r = rnd() * w.reduce((x, y) => x + y, 0);
      for (let i = 0; i < a.length; i++) if ((r -= w[i]) < 0) return a[i];
      return a[a.length - 1];
    };
    const addD = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    const br = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    const produtos = ['Tapioca Tradicional 1kg', 'Tapioca Tradicional 500g', 'Tapioca Granulada 500g', 'Goma Pronta 1kg', 'Tapioca Integral 500g'];
    const problemas = ['Cor', 'Vazamento', 'Estufado', 'Cor/Vazamento'];
    const pesoProb = [4, 3, 2, 1.5];
    const ini = new Date(2026, 8, 1), dias = 90;
    const lote = (fab) => `L${String(fab.getDate()).padStart(2, '0')}${String(fab.getMonth() + 1).padStart(2, '0')}${String(fab.getFullYear()).slice(2)}-${pick(['A', 'B', 'C', 'D'])}${Math.floor(rnd() * 90 + 10)}`;

    const filial = [['Data de entrada', 'Motivo 1  (De onde veio)', 'Marca', 'Lote', 'Fabricação', 'Quantidade (FD/CX)', 'Planta', 'Motivo 2 (Problema apresentado)', 'Observação / Status do pallet']];
    const entrada = [['Data de Entrada', 'Motivo 01', 'Produto', 'Lote', 'Data de Fabricação', 'Quantidade (FD/CX)', 'Motivo 02', 'Planta Produtora']];
    const revisao = [['Data da Revisão', 'Produto', 'Lote', 'Liberado para Estoque', 'Reprocesso (Envio Produção)', 'Descarte (Fécula Tipo B)', 'Soma da quantidade revisada', 'Observação', 'Quantidade de Pessoas Revisando']];
    const entradasM = [];

    for (let i = 0; i < 72; i++) {
      const d = addD(ini, Math.floor(rnd() * dias));
      const fab = addD(d, -(10 + Math.floor(rnd() ** 2 * 720)));
      const st = pick(['Enviado para matriz', 'Enviado para fecularia', 'Na Filial - Ainda no estoque', 'Na Filial - Separado para Devolução'], [4, 2, 3, 1.5]);
      const row = { d, fab, origem: pick(['Estoque', 'Devolução'], [6, 4]), produto: pick(produtos), lote: lote(fab), qtd: 5 * (1 + Math.floor(rnd() * 14)), planta: pick(['Filial', 'Matriz'], [7, 3]), prob: pick(problemas, pesoProb) };
      filial.push([br(d), row.origem, row.produto, row.lote, br(fab), row.qtd, row.planta, row.prob, st]);
      if (st === 'Enviado para matriz' && rnd() < 0.85) entradasM.push({ ...row, d: addD(d, 1 + Math.floor(rnd() * 4)) });
    }
    for (let i = 0; i < 28; i++) {
      const d = addD(ini, Math.floor(rnd() * dias));
      const fab = addD(d, -(10 + Math.floor(rnd() ** 2 * 720)));
      entradasM.push({ d, fab, origem: pick(['Estoque', 'Devolução', 'Exportação'], [5, 3, 1]), produto: pick(produtos), lote: lote(fab), qtd: 10 * (1 + Math.floor(rnd() * 12)), planta: pick(['Filial', 'Matriz'], [2, 8]), prob: pick(problemas, pesoProb) });
    }
    entradasM.sort((a, b) => a.d - b.d);
    const fim = addD(ini, dias);
    entradasM.forEach((e) => {
      entrada.push([br(e.d), e.origem, e.produto, e.lote, br(e.fab), e.qtd, e.prob, e.planta]);
      if (e.d > addD(fim, -6) || rnd() > 0.82) return; // ainda em revisão
      const parcial = rnd() < 0.15 ? 0.6 : 1;
      const total = Math.round(e.qtd * parcial);
      const lib = Math.round(total * (0.4 + rnd() * 0.45));
      const desc = Math.round((total - lib) * rnd() * 0.6);
      const rep = total - lib - desc;
      const dr = addD(e.d, 1 + Math.floor(rnd() * 7));
      revisao.push([br(dr), e.produto, e.lote, lib, rep, desc, lib + rep + desc, pick(['', '', '', 'Revisão completa', 'Parte com embalagem danificada', 'Falha de selagem', 'Cor fora do padrão em parte das caixas']), 2 + Math.floor(rnd() * 4)]);
    });
    return { filial, matrizEntrada: entrada, matrizRevisao: revisao };
  }

  /* ---------------- estado ---------------- */
  const st = {
    dados: [],
    filtrados: [],
    exemplo: true,
    filtros: { de: '', ate: '', escopo: 'ambos', fabDe: '', fabAte: '' },
    ms: {},
    busca: '',
    histAbertos: new Set(), // meses do histórico abertos por tipo de alteração
    histChaves: [],
    soSemFab: false, // tabela mostrando só entradas sem data de fabricação válida
    ordem: { k: 'data', dir: -1 },
    pagina: 1,
    charts: {},
    arquivosSessao: null, // arquivos enviados nesta sessão (caso não caibam no localStorage)
    vinculos: {}, // arquivos vinculados do computador (handles)
  };

  function lerFontes() {
    let salvo = lsGet(LS_FONTES, {});
    // config.js mudou as fontes padrão (versaoFontes): descarta links antigos salvos neste navegador
    if ((salvo.versao || 0) !== (CFG.versaoFontes || 0)) salvo = { usarExemplo: salvo.usarExemplo };
    const f = {};
    FONTES_DEF.forEach(({ key }) => { f[key] = { ...CFG.fontes[key], ...(salvo[key] || {}) }; });
    f.usarExemplo = !!salvo.usarExemplo;
    return f;
  }

  /* ---------------- arquivo vinculado do computador (Edge/Chrome) ----------------
     O navegador não deixa um site abrir um caminho C:\... sozinho. Com a File System Access API
     o usuário escolhe o arquivo uma vez; guardamos a "ligação" (handle) no IndexedDB e relemos
     o arquivo a cada abertura/Atualizar — ex.: o Excel da pasta do SharePoint sincronizada pelo OneDrive. */
  const podeVincular = typeof window.showOpenFilePicker === 'function';
  const idb = (() => {
    let p;
    const abrir = () => (p ||= new Promise((ok, erro) => {
      const r = indexedDB.open('qc_db', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('vinculos');
      r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error);
    }));
    const tx = async (modo, fn) => {
      const db = await abrir();
      return new Promise((ok, erro) => {
        const t = db.transaction('vinculos', modo), req = fn(t.objectStore('vinculos'));
        t.oncomplete = () => ok(req && req.result); t.onerror = () => erro(t.error);
      });
    };
    return {
      get: (k) => tx('readonly', (s) => s.get(k)),
      set: (k, v) => tx('readwrite', (s) => s.put(v, k)),
      del: (k) => tx('readwrite', (s) => s.delete(k)),
      clear: () => tx('readwrite', (s) => s.clear()),
    };
  })();
  async function lerVinculos() {
    const v = {};
    if (!podeVincular) return v;
    try { for (const { key } of FONTES_DEF) { const h = await idb.get(key); if (h) v[key] = h; } } catch { /* sem IndexedDB */ }
    return v;
  }
  async function lerVinculo(h, aba) {
    if ((await h.queryPermission({ mode: 'read' })) !== 'granted') return { pendente: true };
    let file;
    try { file = await h.getFile(); } catch (e) {
      if (e.name === 'NotFoundError') throw new Error(`o arquivo vinculado "${h.name}" não foi encontrado (foi movido, renomeado ou saiu da sincronização). Vincule de novo em Fontes.`);
      throw new Error(`não foi possível ler "${h.name}" agora (o OneDrive pode estar sincronizando). Tente Atualizar em instantes.`);
    }
    return { aoa: await lerArquivo(file, aba), info: { nome: file.name, mod: file.lastModified } };
  }
  // pedido de permissão precisa de um clique do usuário (botão Permitir / Atualizar)
  async function pedirPermissoes() {
    for (const h of Object.values(st.vinculos || {})) {
      try { if ((await h.queryPermission({ mode: 'read' })) !== 'granted') await h.requestPermission({ mode: 'read' }); } catch { /* ignora */ }
    }
  }

  async function carregarDados() {
    const fontes = lerFontes();
    const arquivos = st.arquivosSessao || lsGet(LS_ARQ, {});
    st.vinculos = await lerVinculos();
    const algumaConfigurada = FONTES_DEF.some(({ key }) => st.vinculos[key] || arquivos[key] || (fontes[key].url || '').trim());
    st.exemplo = fontes.usarExemplo || !algumaConfigurada;
    const brutos = {}, erros = [], infoVinc = {}, pendentes = [];
    let infoSync = null; // dados/filial-info.json (sincronização do Excel do SharePoint)
    $('btnAtualizar').disabled = true;
    if (st.exemplo) Object.assign(brutos, gerarExemplo());
    else {
      await Promise.all(FONTES_DEF.map(async ({ key, titulo }) => {
        brutos[key] = null;
        if (st.vinculos[key]) { // 1º: arquivo vinculado do computador
          try {
            const r = await lerVinculo(st.vinculos[key], fontes[key].aba);
            if (r.aoa) { brutos[key] = r.aoa; infoVinc[key] = r.info; return; }
            pendentes.push({ titulo, nome: st.vinculos[key].name });
          } catch (e) { erros.push(`${titulo}: ${e.message}`); }
        }
        try { // 2º: arquivo enviado · 3º: link
          if (arquivos[key]) brutos[key] = arquivos[key].aoa;
          else if ((fontes[key].url || '').trim()) {
            brutos[key] = await buscarUrl(fontes[key].url, fontes[key].aba);
            if (key === 'filial' && !/^https?:/i.test(fontes[key].url)) {
              try { const r = await fetch(fontes[key].url.replace(/[^/]*$/, 'filial-info.json') + '?v=' + Date.now(), { cache: 'no-store' }); if (r.ok) infoSync = await r.json(); } catch { /* opcional */ }
            }
          }
        } catch (e) { erros.push(`${titulo}: ${e.message}`); brutos[key] = null; }
      }));
    }
    // aviso para liberar a leitura do arquivo do computador
    const av = $('avisoVinculo');
    if (pendentes.length) {
      av.querySelector('.av-txt').innerHTML = 'Para ler ' + pendentes.map((p) => `<b>${esc(p.titulo)}</b> direto do arquivo <b>${esc(p.nome)}</b>`).join(' e ') +
        ' do seu computador, o navegador precisa da sua autorização.' + (pendentes.some((p) => brutos[FONTES_DEF.find((f) => f.titulo === p.titulo).key]) ? ' Enquanto isso, mostrando os dados do link.' : '');
      av.classList.remove('hidden');
    } else av.classList.add('hidden');
    // produção mensal (aba "Produzido Mês" da planilha da Filial, sincronizada em dados/produzido.csv)
    st.producao = {};
    if (!st.exemplo && CFG.producao) {
      try {
        const r = await fetch(CFG.producao + (CFG.producao.includes('?') ? '&' : '?') + 'v=' + Date.now(), { cache: 'no-store' });
        if (r.ok) (await r.text()).split(/\r?\n/).slice(1).forEach((l) => {
          const [pl, y, m, q] = l.split(',');
          const v = parseFloat(q);
          if (pl && +y && +m && v > 0) ((st.producao[pl.trim()] ||= {})[+y] ||= {})[+m] = v;
        });
      } catch { /* opcional: sem produção, o histórico mostra só o alterado */ }
    }
    const proc = (fn, aoa, titulo) => { if (!aoa) return []; try { return fn(aoa); } catch (e) { erros.push(`${titulo}: ${e.message}`); return []; } };
    const filial = proc(processarFilial, brutos.filial, 'Filial');
    const mEnt = proc(processarMatrizEntrada, brutos.matrizEntrada, 'Matriz – Entrada');
    const mRev = proc(processarMatrizRevisao, brutos.matrizRevisao, 'Matriz – Revisão');
    st.dados = consolidar(filial, mEnt, mRev);
    $('btnAtualizar').disabled = false;

    $('fonteBadge').innerHTML = st.exemplo
      ? '<span class="text-amber-600 font-medium">Dados de exemplo</span>'
      : `<span class="text-emerald-700 font-medium">Dados reais</span> (${filial.length} Filial · ${mEnt.length} entradas Matriz · ${new Set(mRev.map((r) => r.lote + r.data)).size} revisões)` +
        // de onde veio a Filial e até quando vai: deixa claro quando um navegador está com dado parado
        (() => {
          const ult = filial.map((r) => r.data).filter(isIso).sort().pop();
          const fUrl = (fontes.filial.url || '').trim();
          const dh = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
          const origem = infoVinc.filial ? 'arquivo do computador' : arquivos.filial ? 'arquivo enviado' : /docs.google.com/.test(fUrl) ? 'Google Planilhas'
            : infoSync ? 'SharePoint (Excel salvo em ' + dh(infoSync.excelModificadoEm) + ')' : 'link configurado';
          return `<br class="sm:hidden"><span class="sm:ml-1">· Filial via <b>${origem}</b>${ult ? `, última entrada <b>${fmtData(ult)}</b>` : ''}</span>`;
        })();
    $('ultimaAtualizacao').textContent = 'Atualizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (erros.length) toast('Problema ao carregar: ' + erros.join(' | '), 9000);
    atualizarOpcoesFiltros();
    aplicar();
  }

  /* ---------------- multiselect ---------------- */
  function criarMultiSelect(el, onChange) {
    const sel = new Set();
    let opcoes = [];
    el.innerHTML = `
      <div class="relative">
        <button type="button" class="inp w-full flex items-center justify-between gap-2 text-left">
          <span class="truncate">Todos</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="shrink-0 text-slate-400"><path d="M6 9l6 6 6-6"/></svg>
        </button>
        <div class="ms-panel hidden absolute z-40 mt-1 w-full min-w-[230px] card shadow-lg p-2">
          <input type="text" placeholder="Buscar…" class="inp w-full mb-2 ms-busca" />
          <div class="flex justify-end mb-1"><button type="button" class="text-xs text-brand hover:underline ms-limpar">Limpar seleção</button></div>
          <div class="ms-opts max-h-56 overflow-y-auto scroll-thin"></div>
        </div>
      </div>`;
    const btn = el.querySelector('button'), painel = el.querySelector('.ms-panel'), busca = el.querySelector('.ms-busca'), lista = el.querySelector('.ms-opts');
    const rotulo = () => {
      el.querySelector('button span').textContent = sel.size === 0 ? 'Todos' : sel.size === 1 ? [...sel][0] : `${sel.size} selecionados`;
      btn.classList.toggle('ring-2', sel.size > 0); btn.classList.toggle('ring-brand/30', sel.size > 0);
    };
    const render = () => {
      const q = norm(busca.value);
      const vis = opcoes.filter((o) => !q || norm(o).includes(q));
      lista.innerHTML = vis.length ? vis.map((o) => `
        <label class="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-50 cursor-pointer text-sm">
          <input type="checkbox" class="accent-[#E85D04]" value="${esc(o)}" ${sel.has(o) ? 'checked' : ''}/>
          <span class="truncate">${STATUS_COR[o] ? `<i style="background:${STATUS_COR[o]}" class="inline-block w-2 h-2 rounded-full mr-1.5"></i>` : ''}${esc(o)}</span>
        </label>`).join('') : '<p class="text-xs text-slate-400 px-2 py-2">Nada encontrado</p>';
    };
    btn.addEventListener('click', () => {
      document.querySelectorAll('.ms-panel').forEach((p) => p !== painel && p.classList.add('hidden'));
      painel.classList.toggle('hidden');
      if (!painel.classList.contains('hidden')) { busca.value = ''; render(); busca.focus(); }
    });
    busca.addEventListener('input', render);
    lista.addEventListener('change', (e) => {
      if (e.target.checked) sel.add(e.target.value); else sel.delete(e.target.value);
      rotulo(); onChange();
    });
    el.querySelector('.ms-limpar').addEventListener('click', () => { sel.clear(); render(); rotulo(); onChange(); });
    document.addEventListener('click', (e) => { if (!el.contains(e.target)) painel.classList.add('hidden'); });
    return {
      sel,
      setOpcoes(lst) { opcoes = lst; [...sel].forEach((v) => { if (!lst.includes(v)) sel.delete(v); }); rotulo(); render(); },
      limpar() { sel.clear(); rotulo(); render(); },
    };
  }

  const uniq = (arr) => [...new Set(arr.filter((v) => v !== '' && v != null))];
  const ordemFixa = (fixos, vals) => [...fixos, ...uniq(vals).filter((v) => !fixos.includes(v)).sort((a, b) => a.localeCompare(b, 'pt-BR'))];

  function atualizarOpcoesFiltros() {
    const d = st.dados;
    st.ms.problema.setOpcoes(ordemFixa(['Cor', 'Vazamento', 'Estufado', 'Cor/Vazamento'], d.map((r) => r.problema)));
    st.ms.produto.setOpcoes(uniq(d.map((r) => r.produto)).sort((a, b) => a.localeCompare(b, 'pt-BR')));
    st.ms.lote.setOpcoes(uniq(d.map((r) => r.lote)).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })));
    st.ms.origem.setOpcoes(ordemFixa(['Estoque', 'Devolução', 'Exportação'], d.map((r) => r.origem)));
    st.ms.planta.setOpcoes(ordemFixa(['Filial', 'Matriz'], d.map((r) => r.planta)));
    const presentes = new Set(d.map((r) => r.status));
    st.ms.status.setOpcoes(STATUS.filter((s) => s !== 'Em revisão' && (presentes.has(s) || !['Revisado', 'Sem status'].includes(s))));
  }

  /* ---------------- filtros ---------------- */
  function passa(r) {
    const { de, ate, escopo } = st.filtros;
    const aplicaData = (r.tipo === 'entrada' && escopo !== 'revisao') || (r.tipo === 'revisao' && escopo !== 'entrada');
    if (aplicaData && (de || ate)) {
      if (!r.data) return false;
      if (de && r.data < de) return false;
      if (ate && r.data > ate) return false;
    }
    // Data de fabricação (as linhas de revisão herdam a fabricação da entrada pelo lote).
    // Com o filtro ativo, linhas sem data de fabricação válida ficam de fora.
    const { fabDe, fabAte } = st.filtros;
    if (fabDe || fabAte) {
      if (!isIso(r.fabricacao)) return false;
      if (fabDe && r.fabricacao < fabDe) return false;
      if (fabAte && r.fabricacao > fabAte) return false;
    }
    const m = st.ms;
    if (m.problema.sel.size && !m.problema.sel.has(r.problema)) return false;
    if (m.produto.sel.size && !m.produto.sel.has(r.produto)) return false;
    if (m.lote.sel.size && !m.lote.sel.has(r.lote)) return false;
    if (m.origem.sel.size && !m.origem.sel.has(r.origem)) return false;
    if (m.planta.sel.size && !m.planta.sel.has(r.planta)) return false;
    if (m.status.sel.size && !m.status.sel.has(r.status)) return false;
    return true;
  }

  function aplicar() {
    st.filtrados = st.dados.filter(passa);
    st.pagina = 1;
    const n = Object.values(st.ms).filter((m) => m.sel.size).length + (st.filtros.de || st.filtros.ate ? 1 : 0) + (st.filtros.fabDe || st.filtros.fabAte ? 1 : 0);
    $('filtrosAtivos').textContent = n ? `(${n} ativo${n > 1 ? 's' : ''})` : '';
    renderKpis();
    renderGraficos();
    renderTabela();
  }

  /* ---------------- KPIs ---------------- */
  function renderKpis() {
    const f = st.filtrados;
    const entradas = f.filter((r) => r.tipo === 'entrada');
    const total = sum(entradas);
    const totFilial = sum(entradas.filter((r) => r.fonte === 'Filial'));
    const naFilial = f.filter((r) => r.fonte === 'Filial' && r.status === 'Na Filial');
    const naFilialEstoque = sum(naFilial.filter((r) => r.statusDet.includes('estoque')));
    const mEnt = f.filter((r) => r.fonte === 'Matriz' && r.tipo === 'entrada');
    const entM = Math.round(sum(mEnt));
    const rev = f.filter((r) => r.tipo === 'revisao');
    // revisado arredondado para inteiro (0,5 ou mais sobe; abaixo de 0,5 desce)
    const revTot = Math.round(sum(rev));
    const lib = Math.round(sum(rev.filter((r) => r.status === 'Liberado')));
    const rep = Math.round(sum(rev.filter((r) => r.status === 'Reprocesso')));
    const desc = Math.round(sum(rev.filter((r) => r.status === 'Envio fecularia'))); // descarte da revisão da Matriz
    const fecFilial = Math.round(sum(entradas.filter((r) => r.fonte === 'Filial' && r.status === 'Envio fecularia'))); // Filial → fecularia direto
    const fecTot = desc + fecFilial;
    // Total revisado = revisado na Matriz + o que a Filial mandou direto para a fecularia
    const revGeral = revTot + fecFilial;
    const devol = sum(entradas.filter((r) => r.origem === 'Devolução'));
    // Para revisão = total que entrou na Matriz − total já revisado (no período/filtros)
    const pendente = Math.max(0, entM - revTot);

    // Cartões no estilo do SGQ: faixa colorida à esquerda, título em caixa alta e número em destaque
    const ACCENTS = ['#111111', '#E85D04', '#FFB703', '#E85D04', '#2D6A4F'];
    let nCard = 0;
    const card = (titulo, valor, unidade, sub, extra = '') => `
      <div class="card p-4 flex flex-col" style="border-left:4px solid ${ACCENTS[nCard++ % ACCENTS.length]}">
        <p class="text-xs font-bold text-gray-500 uppercase tracking-wide">${titulo}</p>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-gray-900">${valor}<span class="text-sm font-semibold text-gray-400 ml-1">${unidade}</span></p>
        ${extra}
        <p class="mt-auto pt-2 text-xs text-slate-500 leading-relaxed">${sub}</p>
      </div>`;
    const seg = (v, cor) => (revGeral && v ? `<span style="width:${(v / revGeral) * 100}%;background:${cor}" class="h-full"></span>` : '');
    const linhaLeg = (nome, v, cor) => `<li class="flex items-center gap-1.5"><i style="background:${cor}" class="w-2 h-2 rounded-full"></i>${nome}<span class="ml-auto tabular-nums text-slate-700 font-medium">${fmt(v)}</span><span class="w-12 text-right tabular-nums">${pct(v, revGeral)}</span></li>`;

    $('kpis').innerHTML = [
      card('Total alterado', fmt(total), 'FD/CX', `Filial ${fmt(totFilial)} · Matriz ${fmt(total - totFilial)}`),
      card('Ainda na Filial', fmt(sum(naFilial)), 'FD/CX', `No estoque ${fmt(naFilialEstoque)} · Separado p/ revisão da Matriz ${fmt(sum(naFilial) - naFilialEstoque)}`),
      card('Para revisão na Matriz', fmt(pendente), 'FD/CX', `Entrada na Matriz: <b class="text-slate-700">${fmt(entM)}</b> FD/CX<br>Revisado na Matriz: ${fmt(revTot)} FD/CX`),
      card('Total revisado', fmt(revGeral), 'FD/CX', `Envio fecularia: Filial ${fmt(fecFilial)} · Matriz ${fmt(desc)}`, `
        <div class="mt-3 h-2 w-full rounded-full bg-slate-100 overflow-hidden flex gap-[2px]">${seg(lib, STATUS_COR.Liberado)}${seg(rep, STATUS_COR.Reprocesso)}${seg(fecTot, STATUS_COR['Envio fecularia'])}</div>
        <ul class="mt-2 space-y-1 text-xs text-slate-500">${linhaLeg('Liberado', lib, STATUS_COR.Liberado)}${linhaLeg('Reprocesso', rep, STATUS_COR.Reprocesso)}${linhaLeg('Envio fecularia', fecTot, STATUS_COR['Envio fecularia'])}</ul>`),
      card('Vindo de devolução', pct(devol, total), '', `${fmt(devol)} de ${fmt(total)} FD/CX alterados`),
    ].join('');
  }

  /* ---------------- gráficos ---------------- */
  function initGraficos() {
    Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
    Chart.defaults.font.size = 12;
    Chart.defaults.color = '#64748b';
    Chart.defaults.plugins.tooltip.backgroundColor = '#0f172a';
    Chart.defaults.plugins.tooltip.padding = 10;
    Chart.defaults.plugins.tooltip.cornerRadius = 8;
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
    Chart.defaults.plugins.legend.labels.pointStyle = 'circle';
    const grade = { color: '#eef0f3' };
    const tickNum = { callback: (v) => fmt(v) };
    const tipNum = (c) => ` ${c.dataset.label || c.label}: ${fmt(c.parsed.y ?? c.parsed)} FD/CX`;

    st.charts.problema = new Chart($('chProblema'), {
      type: 'bar',
      data: { labels: [], datasets: [] },
      options: {
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, grid: grade, ticks: tickNum, beginAtZero: true } },
        plugins: {
          legend: { position: 'top', align: 'end' },
          tooltip: { callbacks: { label: tipNum, footer: (items) => 'Total: ' + fmt(items.reduce((a, i) => a + i.parsed.y, 0)) + ' FD/CX' } },
        },
      },
    });
    st.charts.status = new Chart($('chStatus'), {
      type: 'doughnut',
      data: { labels: [], datasets: [{ data: [], backgroundColor: [], borderColor: '#fff', borderWidth: 2, hoverOffset: 6 }] },
      options: {
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: { position: window.innerWidth < 640 ? 'bottom' : 'right' },
          tooltip: { callbacks: { label: (c) => { const t = c.dataset.data.reduce((a, b) => a + b, 0); return ` ${c.label}: ${fmt(c.parsed)} FD/CX (${pct(c.parsed, t)})`; } } },
        },
      },
    });
    // a fonte Inter pode carregar depois do 1º desenho: redesenha para as legendas não cortarem
    if (document.fonts?.load) document.fonts.load('12px Inter').then(() => Object.values(st.charts).forEach((c) => c.update('none'))).catch(() => {});
  }

  function renderGraficos() {
    const f = st.filtrados;
    const entradas = f.filter((r) => r.tipo === 'entrada');

    // 1) Por tipo de alteração, empilhado por planta produtora
    const probs = uniq(entradas.map((r) => r.problema));
    probs.sort((a, b) => sum(entradas.filter((r) => r.problema === b)) - sum(entradas.filter((r) => r.problema === a)));
    const plantas = ordemFixa(['Filial', 'Matriz'], entradas.map((r) => r.planta)).filter((p) => entradas.some((r) => r.planta === p));
    const chP = st.charts.problema;
    chP.data.labels = probs;
    chP.data.datasets = plantas.map((p, i) => ({
      label: `Planta ${p}`,
      data: probs.map((pr) => sum(entradas.filter((r) => r.problema === pr && r.planta === p))),
      backgroundColor: COR_SERIE[i % COR_SERIE.length],
      borderRadius: 4, borderSkipped: 'start', maxBarThickness: 56,
      borderColor: '#fff', borderWidth: { top: plantas.length > 1 ? 2 : 0 },
    }));
    chP.update();

    // 2) Status / destino 
    const porStatus = {};
    const add = (k, v) => { if (v > 0) porStatus[k] = (porStatus[k] || 0) + v; };
    let entMatriz = 0, revisadoTot = 0;
    f.forEach((r) => {
      if (r.fonte === 'Filial') add(r.status, r.qtd);
      else if (r.tipo === 'entrada') entMatriz += r.qtd;
      else { revisadoTot += r.qtd; add(r.status, r.qtd); }
    });
    add('Em revisão', entMatriz - revisadoTot); // total de entrada na Matriz − total revisado
    const labelsS = STATUS.filter((s) => porStatus[s]);
    const chS = st.charts.status;
    chS.data.labels = labelsS;
    chS.data.datasets[0].data = labelsS.map((s) => porStatus[s]);
    chS.data.datasets[0].backgroundColor = labelsS.map((s) => STATUS_COR[s]);
    chS.options.plugins.legend.position = window.innerWidth < 640 ? 'bottom' : 'right';
    chS.update();

    renderHistorico(entradas);
  }

  /* ---------------- histórico por mês de fabricação ---------------- */
  function renderHistorico(entradas) {
    const anoMin = Number(CFG.historicoAPartirDe) || 0;
    const antigos = entradas.filter((r) => isIso(r.fabricacao) && +r.fabricacao.slice(0, 4) < anoMin);
    const comFab = entradas.filter((r) => isIso(r.fabricacao) && +r.fabricacao.slice(0, 4) >= anoMin && (r.planta === 'Filial' || r.planta === 'Matriz'));
    const semFab = entradas.filter((r) => !isIso(r.fabricacao));
    const outraPlanta = entradas.filter((r) => isIso(r.fabricacao) && +r.fabricacao.slice(0, 4) >= anoMin && r.planta !== 'Filial' && r.planta !== 'Matriz');
    const notas = [];
    if (semFab.length) notas.push(fmt(sum(semFab)) + ' FD/CX sem data de fabricação válida');
    if (antigos.length) notas.push(fmt(sum(antigos)) + ' FD/CX fabricados antes de ' + anoMin);
    if (outraPlanta.length) notas.push(fmt(sum(outraPlanta)) + ' FD/CX sem planta (Filial/Matriz) informada');
    $('fabNota').innerHTML = notas.length ? 'Fora do histórico: ' + notas.join(' · ') + '.' +
      (semFab.length ? ' <button type="button" data-acao="ver-sem-fab" class="text-brand hover:underline font-medium">Ver os sem data de fabricação na tabela</button>' : '') : '';

    if (!comFab.length) { $('histFab').innerHTML = '<p class="text-sm text-slate-400 py-6 text-center">Nenhum registro com data de fabricação para os filtros atuais.</p>'; $('histLegenda').innerHTML = ''; st.histChaves = []; atualizarBotaoHist(); return; }
    const hoje = new Date(), anoAtual = hoje.getFullYear(), mesAtual = hoje.getMonth() + 1;
    const anos = uniq(comFab.map((r) => +r.fabricacao.slice(0, 4))).sort((x, y) => x - y);
    // tot[planta][ano][mes] = { t: total, p: { tipo: qtd } } ; mês 0 = total do ano
    const tot = {};
    const acum = (o, r) => { o.t += r.qtd; o.p[r.problema] = (o.p[r.problema] || 0) + r.qtd; };
    const no = (pl, y, m) => (((tot[pl] ||= {})[y] ||= {})[m] ||= { t: 0, p: {} });
    const geral = { t: 0, p: {} };
    comFab.forEach((r) => {
      const y = +r.fabricacao.slice(0, 4), m = +r.fabricacao.slice(5, 7);
      acum(no(r.planta, y, m), r); acum(no(r.planta, y, 0), r); acum(geral, r);
    });
    const tipos = Object.keys(geral.p).sort((x, y) => geral.p[y] - geral.p[x]);
    const corTipo = (t) => TIPO_COR[t] || TIPO_COR_OUTROS;
    const temOutros = tipos.some((t) => !TIPO_COR[t]);
    $('histLegenda').innerHTML = tipos.filter((t) => TIPO_COR[t]).map((t) => '<span class="inline-flex items-center gap-1.5"><i class="w-2.5 h-2.5 rounded-sm inline-block" style="background:' + TIPO_COR[t] + '"></i>' + esc(t) + '</span>').join('') +
      (temOutros ? '<span class="inline-flex items-center gap-1.5"><i class="w-2.5 h-2.5 rounded-sm inline-block" style="background:' + TIPO_COR_OUTROS + '"></i>Outros</span>' : '');

    // barra empilhada por tipo (fina, embaixo do número)
    const barra = (o, max) => {
      if (!o || !o.t) return '';
      const largura = Math.max(2, (o.t / max) * 100);
      const partes = []; let acc = 0, outros = 0;
      tipos.forEach((t) => { const v = o.p[t] || 0; if (!v) return; if (TIPO_COR[t]) partes.push([TIPO_COR[t], v]); else outros += v; });
      if (outros) partes.push([TIPO_COR_OUTROS, outros]);
      const stops = partes.map(([c, v]) => { const de = acc; acc += (v / o.t) * largura; return c + ' ' + de.toFixed(2) + '% ' + acc.toFixed(2) + '%'; });
      return 'background:linear-gradient(to left,' + stops.join(',') + ',transparent ' + acc.toFixed(2) + '%) no-repeat right bottom / 100% 4px';
    };
    const dica = (o) => (o && o.t ? Object.entries(o.p).sort((x, y) => y[1] - x[1]).map(([t, v]) => t + ': ' + fmt(v) + ' (' + pct(v, o.t) + ')').join('\n') : '');
    const pctProd = (a, b) => (b ? ((a / b) * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%' : '—');
    const detalhe = (o, k, cls, extra = 0) => Object.entries(o.p).sort((x, y) => y[1] - x[1]).map(([t, v]) =>
      '<tr data-pai="' + k + '" class="' + cls + ' bg-slate-50 text-[12px] text-slate-600' + (st.histAbertos.has(k) ? '' : ' hidden') + '">' +
      '<td class="py-0.5 pl-5 pr-2"><span class="inline-flex items-center gap-1.5 min-w-0"><i class="w-2 h-2 rounded-sm inline-block shrink-0" style="background:' + corTipo(t) + '"></i><span>' + esc(t) + '</span></span></td>' +
      '<td class="py-0.5 pl-2 text-right tabular-nums whitespace-nowrap">' + fmt(v) + ' <span class="text-slate-400">· ' + pct(v, o.t) + '</span></td>' + (extra ? '<td colspan="' + extra + '"></td>' : '') + '</tr>').join('');
    const seta = (k) => '<svg class="hist-seta inline w-3 h-3 mr-1 text-slate-400 transition-transform' + (st.histAbertos.has(k) ? ' rotate-90' : '') + '" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M7 5l6 5-6 5z"/></svg>';
    const cor = { Matriz: COR_SERIE[1], Filial: COR_SERIE[0] };
    st.histChaves = [];

    $('histFab').innerHTML = ['Matriz', 'Filial'].map((planta) => {
      const dados = tot[planta] || {};
      const maxMes = Math.max(1, ...Object.values(dados).flatMap((o) => Object.entries(o).filter(([m]) => m !== '0').map(([, x]) => x.t)));
      const totalPlanta = Object.values(dados).reduce((s, o) => s + (o[0] ? o[0].t : 0), 0);
      const anosPlanta = anos.filter((y) => dados[y] && dados[y][0] && dados[y][0].t > 0);
      const tabelas = anosPlanta.length ? anosPlanta.map((y) => {
        const meses = Object.keys(dados[y]).map(Number).filter((m) => m > 0);
        const ultimo = y < anoAtual ? 12 : y === anoAtual ? Math.max(mesAtual, ...meses) : Math.max(...meses);
        const prod = ((st.producao || {})[planta] || {})[y] || {};
        const temProd = Object.keys(prod).length > 0, extra = temProd ? 2 : 0;
        const celProd = (alt, p, cls) => temProd ? '<td class="py-1 pl-2 text-right tabular-nums ' + (p ? 'text-slate-600' : 'text-slate-300') + ' ' + cls + '">' + (p ? fmt(p) : '—') + '</td>' +
          '<td class="py-1 pl-2 text-right tabular-nums whitespace-nowrap ' + (p ? 'text-slate-900' : 'text-slate-300') + ' ' + cls + '">' + pctProd(alt, p) + '</td>' : '';
        let prodTot = 0, altComProd = 0;
        const linhas = [];
        for (let m = 1; m <= ultimo; m++) {
          const o = dados[y][m], v = o ? o.t : 0, k = planta + '|' + y + '|' + m;
          if (prod[m]) { prodTot += prod[m]; altComProd += v; }
          if (v) st.histChaves.push(k);
          linhas.push('<tr' + (v ? ' data-k="' + k + '" title="' + esc(dica(o)) + '" class="border-b border-slate-100 cursor-pointer hover:bg-slate-50"' : ' class="border-b border-slate-100"') + '>' +
            '<td class="py-1 pr-2 text-slate-600 whitespace-nowrap">' + (v ? seta(k) : '<span class="inline-block w-3 mr-1"></span>') + MESES[m - 1] + '</td>' +
            '<td class="py-1 pl-2 text-right tabular-nums ' + (v ? 'text-slate-900' : 'text-slate-300') + '" style="' + barra(o, maxMes) + '">' + fmt(v) + '</td>' + celProd(v, prod[m], '') + '</tr>' +
            (v ? detalhe(o, k, '', extra) : ''));
        }
        const oa = dados[y][0], ka = planta + '|' + y + '|0';
        st.histChaves.push(ka);
        return '<div class="min-w-0">' +
          '<h5 class="font-semibold text-sm mb-1">' + y + '</h5>' +
          '<table class="w-full text-[13px]"><thead><tr class="text-xs text-slate-500 border-b border-slate-200"><th class="text-left font-medium py-1">Mês</th><th class="text-right font-medium py-1">Alterado (FD/CX)</th>' +
            (temProd ? '<th class="text-right font-medium py-1 pl-2">Produzido</th><th class="text-right font-medium py-1 pl-2" title="Alterado ÷ produzido no mês">% alterado</th>' : '') + '</tr></thead>' +
          '<tbody>' + linhas.join('') + '</tbody>' +
          '<tfoot><tr data-k="' + ka + '" title="' + esc(dica(oa)) + '" class="border-t-2 border-slate-300 font-semibold cursor-pointer hover:bg-slate-50"><td class="py-1.5 whitespace-nowrap">' + seta(ka) + 'Total</td><td class="py-1.5 text-right tabular-nums">' + fmt(oa.t) + '</td>' +
          (temProd ? '<td class="py-1.5 pl-2 text-right tabular-nums">' + fmt(prodTot) + '</td><td class="py-1.5 pl-2 text-right tabular-nums whitespace-nowrap" title="' + esc('Alterado nos meses com produção lançada (' + fmt(altComProd) + ' FD/CX) ÷ produzido') + '">' + pctProd(altComProd, prodTot) + '</td>' : '') + '</tr>' +
          detalhe(oa, ka, 'font-normal', extra) + '</tfoot></table></div>';
      }).join('') : '<p class="text-sm text-slate-400">Sem alteração registrada para os filtros atuais.</p>';
      return '<div>' +
        '<div class="flex items-baseline gap-2 border-b border-slate-200 pb-1 mb-3"><i class="w-2.5 h-2.5 rounded-full inline-block" style="background:' + cor[planta] + '"></i>' +
        '<h4 class="font-semibold">' + planta + '</h4><span class="ml-auto text-xs text-slate-500">Total: <b class="text-slate-700 tabular-nums">' + fmt(totalPlanta) + '</b> FD/CX</span></div>' +
        '<div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-8 gap-y-6 items-start">' + tabelas + '</div></div>';
    }).join('');
    atualizarBotaoHist();
  }
  /* ---------------- baixar histórico (JPEG / PDF) ---------------- */
  const carregados = {};
  function carregarScript(src) {
    return (carregados[src] ||= new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = () => { delete carregados[src]; erro(new Error('Não foi possível carregar ' + src)); };
      document.head.appendChild(s);
    }));
  }
  function resumoFiltros() {
    const nomes = { problema: 'Alteração', produto: 'Produto', lote: 'Lote', origem: 'De onde veio', planta: 'Planta', status: 'Status' };
    const p = [];
    if (st.filtros.de || st.filtros.ate) p.push('Período: ' + (st.filtros.de ? fmtData(st.filtros.de) : '…') + ' a ' + (st.filtros.ate ? fmtData(st.filtros.ate) : '…'));
    if (st.filtros.fabDe || st.filtros.fabAte) p.push('Fabricação: ' + (st.filtros.fabDe ? fmtData(st.filtros.fabDe) : '…') + ' a ' + (st.filtros.fabAte ? fmtData(st.filtros.fabAte) : '…'));
    Object.entries(st.ms).forEach(([k, m]) => { if (m.sel.size) p.push((nomes[k] || k) + ': ' + [...m.sel].join(', ')); });
    return p.length ? p.join(' · ') : 'Sem filtros';
  }
  async function capturarHistorico() {
    await carregarScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
    const card = $('histFab').closest('.card');
    const agora = new Date();
    const carimbo = agora.toLocaleDateString('pt-BR') + ' ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return window.html2canvas(card, {
      scale: 2, backgroundColor: '#ffffff', windowWidth: 1440, useCORS: true, logging: false,
      onclone: (doc) => {
        const c = doc.getElementById('histFab').closest('.card');
        c.style.width = '1300px'; c.style.boxShadow = 'none'; c.style.border = '0';
        const info = doc.createElement('p');
        info.style.cssText = 'font-size:11px;color:#64748b;margin:-8px 0 14px';
        info.textContent = 'Gerado em ' + carimbo + ' · ' + resumoFiltros();
        c.querySelector('#histLegenda').before(info);
        // o html2canvas desenha o texto um pouco mais baixo: compensa barras, marcadores e esconde as setinhas
        const css = doc.createElement('style');
        css.textContent = '#histFab td[style*="gradient"]{padding-bottom:9px!important}' +
          '#histFab td{vertical-align:top}#histFab i,#histLegenda i{position:relative;top:4px}' +
          '.hist-seta,#histFab td>span.w-3{display:none!important}';
        doc.head.appendChild(css);
      },
    });
  }
  // procura, de baixo para cima, uma linha de pixels "vazia" (toda da mesma cor) para não cortar texto ao paginar
  function pontoDeCorte(canvas, limite, minimo) {
    const ctx = canvas.getContext('2d'), w = canvas.width;
    for (let y = Math.floor(limite); y > minimo; y--) {
      const d = ctx.getImageData(0, y, w, 1).data;
      let igual = true;
      for (let i = 4; i < d.length; i += 4) { if (d[i] !== d[0] || d[i + 1] !== d[1] || d[i + 2] !== d[2]) { igual = false; break; } }
      if (igual) return y;
    }
    return Math.floor(limite);
  }
  async function baixarHistorico(formato, botao) {
    const txt = botao.textContent;
    botao.disabled = true; botao.textContent = '…';
    try {
      const canvas = await capturarHistorico();
      const nome = 'historico-tapioca-alterada-' + new Date().toISOString().slice(0, 10);
      if (formato === 'jpg') {
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/jpeg', 0.92); a.download = nome + '.jpg';
        document.body.appendChild(a); a.click(); a.remove();
        return;
      }
      await carregarScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
      const pdf = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const mg = 8, pw = 297 - mg * 2, ph = 210 - mg * 2;
      const pxPorMm = canvas.width / pw, alturaPag = ph * pxPorMm;
      let y = 0, pagina = 0;
      while (y < canvas.height - 1) {
        let fim = y + alturaPag >= canvas.height ? canvas.height : pontoDeCorte(canvas, y + alturaPag, y + alturaPag * 0.6);
        const fatia = document.createElement('canvas');
        fatia.width = canvas.width; fatia.height = fim - y;
        const fc = fatia.getContext('2d');
        fc.fillStyle = '#fff'; fc.fillRect(0, 0, fatia.width, fatia.height);
        fc.drawImage(canvas, 0, y, canvas.width, fim - y, 0, 0, canvas.width, fim - y);
        if (pagina++) pdf.addPage();
        pdf.addImage(fatia.toDataURL('image/jpeg', 0.92), 'JPEG', mg, mg, pw, (fim - y) / pxPorMm);
        y = fim;
      }
      pdf.save(nome + '.pdf');
    } catch (e) {
      console.error(e);
      alert('Não foi possível gerar o arquivo. Verifique a conexão com a internet e tente de novo.');
    } finally {
      botao.disabled = false; botao.textContent = txt;
    }
  }

  function atualizarBotaoHist() {
    const todos = st.histChaves.length && st.histChaves.every((k) => st.histAbertos.has(k));
    $('btnHistTodos').textContent = todos ? 'Fechar todos os meses' : 'Abrir todos os meses';
    $('btnHistTodos').classList.toggle('hidden', !st.histChaves.length);
  }
  function alternarHist(k, abrir) {
    if (abrir === undefined) abrir = !st.histAbertos.has(k);
    if (abrir) st.histAbertos.add(k); else st.histAbertos.delete(k);
    document.querySelectorAll('#histFab tr[data-pai="' + k + '"]').forEach((tr) => tr.classList.toggle('hidden', !abrir));
    const s = document.querySelector('#histFab tr[data-k="' + k + '"] .hist-seta');
    if (s) s.classList.toggle('rotate-90', abrir);
  }

  /* ---------------- tabela ---------------- */
  const COLS = [
    { k: 'fonte', t: 'Fonte' },
    { k: 'tipoLabel', t: 'Tipo' },
    { k: 'data', t: 'Data', f: fmtData },
    { k: 'origem', t: 'De onde veio' },
    { k: 'produto', t: 'Marca / Produto' },
    { k: 'lote', t: 'Lote' },
    { k: 'fabricacao', t: 'Fabricação', f: fmtData },
    { k: 'qtd', t: 'Qtd (FD/CX)', num: true },
    { k: 'planta', t: 'Planta' },
    { k: 'problema', t: 'Alteração' },
    { k: 'statusDet', t: 'Status' },
    { k: 'obs', t: 'Observação' },
  ];

  function linhasTabela() {
    const q = norm(st.busca);
    const termos = q ? q.split(' ') : [];
    const lst = st.filtrados.filter((r) => termos.every((t) => r._busca.includes(t)) && (!st.soSemFab || (r.tipo === 'entrada' && !isIso(r.fabricacao))));
    const { k, dir } = st.ordem;
    return lst.sort((a, b) => {
      const va = a[k] ?? '', vb = b[k] ?? '';
      const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR', { numeric: true });
      return c * dir || a.id - b.id;
    });
  }

  function renderTabela() {
    $('tabHead').innerHTML = COLS.map((c) => {
      const seta = st.ordem.k === c.k ? (st.ordem.dir > 0 ? ' ▲' : ' ▼') : '';
      return `<th data-k="${c.k}" class="sortable px-3 py-2.5 font-medium whitespace-nowrap ${c.num ? 'text-right' : 'text-left'}">${c.t}${seta}</th>`;
    }).join('');
    const lst = linhasTabela();
    const paginas = Math.max(1, Math.ceil(lst.length / POR_PAGINA));
    st.pagina = Math.min(st.pagina, paginas);
    const ini = (st.pagina - 1) * POR_PAGINA;
    const pag = lst.slice(ini, ini + POR_PAGINA);
    $('tabBody').innerHTML = pag.length ? pag.map((r) => `
      <tr class="hover:bg-slate-50">
        ${COLS.map((c) => {
          if (c.k === 'statusDet') return `<td class="px-3 py-2"><span class="pill bg-slate-100 text-slate-700"><i style="background:${STATUS_COR[r.status] || '#94a3b8'}"></i>${esc(r.statusDet)}</span></td>`;
          if (c.k === 'fonte') return `<td class="px-3 py-2"><span class="text-xs font-medium ${r.fonte === 'Filial' ? 'text-sky-700' : 'text-orange-700'}">${r.fonte}</span></td>`;
          const v = c.f ? c.f(r[c.k]) : c.num ? fmt(r[c.k]) : r[c.k];
          return `<td class="px-3 py-2 whitespace-nowrap ${c.num ? 'text-right tabular-nums font-medium' : ''} ${c.k === 'obs' ? 'max-w-[260px] truncate text-slate-500' : ''}" ${c.k === 'obs' ? `title="${esc(v)}"` : ''}>${esc(v || '—')}</td>`;
        }).join('')}
      </tr>`).join('')
      : `<tr><td colspan="${COLS.length}" class="px-3 py-10 text-center text-slate-400">Nenhum registro para os filtros atuais.</td></tr>`;
    $('tabCount').textContent = `· ${lst.length.toLocaleString('pt-BR')} linha${lst.length === 1 ? '' : 's'}`;
    $('chipSemFab').classList.toggle('hidden', !st.soSemFab);
    $('pagInfo').textContent = lst.length ? `${ini + 1}–${Math.min(ini + POR_PAGINA, lst.length)} de ${lst.length} · página ${st.pagina}/${paginas}` : '';
    $('pagPrev').disabled = st.pagina <= 1;
    $('pagNext').disabled = st.pagina >= paginas;
  }

  function exportar(tipo) {
    const lst = linhasTabela();
    if (!lst.length) return toast('Nada para exportar com os filtros atuais.');
    const cab = [...COLS.map((c) => c.t), 'Pessoas revisando'];
    const nome = `qualidade-tapiocas-${new Date().toISOString().slice(0, 10)}`;
    if (tipo === 'csv') {
      const linhas = lst.map((r) => [...COLS.map((c) => (c.f ? (r[c.k] ? c.f(r[c.k]) : '') : c.num ? String(r[c.k]).replace('.', ',') : r[c.k] ?? '')), r.pessoas || '']);
      const csv = '﻿' + Papa.unparse([cab, ...linhas], { delimiter: ';' });
      baixar(new Blob([csv], { type: 'text/csv;charset=utf-8' }), nome + '.csv');
    } else {
      const toDate = (k) => (isIso(k) ? new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)) : k || '');
      const linhas = lst.map((r) => [...COLS.map((c) => (c.f ? toDate(r[c.k]) : r[c.k] ?? '')), r.pessoas || '']);
      const ws = XLSX.utils.aoa_to_sheet([cab, ...linhas], { cellDates: true, dateNF: 'dd/mm/yyyy' });
      ws['!cols'] = cab.map((c, i) => ({ wch: [10, 9, 11, 13, 26, 14, 11, 11, 9, 14, 30, 34, 10][i] || 12 }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Registros');
      XLSX.writeFile(wb, nome + '.xlsx');
    }
  }
  function baixar(blob, nome) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ---------------- modal de fontes ---------------- */
  let arquivosPendentes = {}, vinculosPendentes = {};
  function abrirFontes() {
    const fontes = lerFontes();
    const arquivos = lsGet(LS_ARQ, {});
    arquivosPendentes = { ...arquivos };
    vinculosPendentes = { ...(st.vinculos || {}) };
    $('fontesForm').innerHTML = FONTES_DEF.map(({ key, titulo, desc }) => `
      <fieldset class="rounded-xl border border-slate-200 p-4" data-key="${key}">
        <legend class="px-1 text-sm font-semibold">${titulo} <span class="font-normal text-slate-400">· ${desc}</span></legend>
        <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div class="sm:col-span-3"><label class="lbl">Link</label><input class="inp w-full f-url" placeholder="https://docs.google.com/spreadsheets/…" value="${esc(fontes[key].url || '')}"/></div>
          <div><label class="lbl">Nome da aba</label><input class="inp w-full f-aba" value="${esc(fontes[key].aba || '')}"/></div>
        </div>
        <div class="mt-3 flex flex-wrap items-center gap-3 text-sm">
          ${podeVincular ? '<button type="button" class="btn-sec f-vinc">Vincular arquivo do computador</button>' : ''}
          <span class="f-vinc-nome text-slate-500">${podeVincular ? '' : 'Para vincular um arquivo do computador (ex.: pasta do SharePoint sincronizada), use o Edge ou o Chrome no PC.'}</span>
        </div>
        <div class="mt-2 flex flex-wrap items-center gap-3 text-sm">
          <label class="btn-sec cursor-pointer">Enviar arquivo (.xlsx/.csv)<input type="file" accept=".xlsx,.xls,.csv" class="hidden f-arq"/></label>
          <span class="f-arq-nome text-slate-500"></span>
        </div>
      </fieldset>`).join('') +
      '<p class="text-xs text-slate-500">Ordem de uso: <b>arquivo vinculado</b> (relido do computador a cada abertura e no Atualizar) → arquivo enviado (cópia fixa) → link. ' +
      'Arquivo vinculado e enviado valem só neste navegador.</p>';
    $('fontesForm').querySelectorAll('fieldset').forEach((fs) => {
      const key = fs.dataset.key;
      const btnV = fs.querySelector('.f-vinc');
      if (btnV) {
        const mostrarV = () => {
          const h = vinculosPendentes[key];
          fs.querySelector('.f-vinc-nome').innerHTML = h
            ? `Vinculado: <b class="text-slate-700">${esc(h.name)}</b> — lido direto do computador. <button type="button" class="text-rose-600 hover:underline f-desv">desvincular</button>`
            : 'Nenhum arquivo vinculado';
          const d = fs.querySelector('.f-desv');
          if (d) d.onclick = () => { delete vinculosPendentes[key]; mostrarV(); };
        };
        btnV.addEventListener('click', async () => {
          try {
            const [h] = await window.showOpenFilePicker({
              id: 'qc-' + key, multiple: false,
              types: [{ description: 'Planilha', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'], 'application/vnd.ms-excel': ['.xls'], 'text/csv': ['.csv'] } }],
            });
            await lerArquivo(await h.getFile(), fs.querySelector('.f-aba').value); // confere se dá para ler
            vinculosPendentes[key] = h;
            mostrarV();
          } catch (err) { if (err.name !== 'AbortError') toast('Não foi possível vincular: ' + err.message, 7000); }
        });
        mostrarV();
      }
      const mostrar = () => {
        const a = arquivosPendentes[key];
        fs.querySelector('.f-arq-nome').innerHTML = a
          ? `Em uso: <b class="text-slate-700">${esc(a.nome)}</b> (${a.aoa.length - 1} linhas) — o arquivo tem prioridade sobre o link. <button type="button" class="text-rose-600 hover:underline f-rem">remover</button>`
          : 'Nenhum arquivo enviado';
        const rem = fs.querySelector('.f-rem');
        if (rem) rem.onclick = () => { delete arquivosPendentes[key]; mostrar(); };
      };
      fs.querySelector('.f-arq').addEventListener('change', async (e) => {
        const file = e.target.files[0]; if (!file) return;
        try {
          const aoa = aoaSerializavel(await lerArquivo(file, fs.querySelector('.f-aba').value));
          arquivosPendentes[key] = { nome: file.name, aoa };
          mostrar();
        } catch (err) { toast('Não foi possível ler o arquivo: ' + err.message, 7000); }
        e.target.value = '';
      });
      mostrar();
    });
    $('modalFontes').classList.remove('hidden');
  }
  function fecharFontes() { $('modalFontes').classList.add('hidden'); }
  async function salvarFontes() {
    const salvo = {};
    $('fontesForm').querySelectorAll('fieldset').forEach((fs) => {
      salvo[fs.dataset.key] = { url: fs.querySelector('.f-url').value.trim(), aba: fs.querySelector('.f-aba').value.trim() };
    });
    salvo.usarExemplo = false;
    salvo.versao = CFG.versaoFontes || 0;
    lsSet(LS_FONTES, salvo);
    if (!lsSet(LS_ARQ, arquivosPendentes)) toast('Arquivo grande demais para salvar no navegador — ele vale só até fechar a página.', 7000);
    st.arquivosSessao = { ...arquivosPendentes };
    if (podeVincular) {
      try { for (const { key } of FONTES_DEF) { if (vinculosPendentes[key]) await idb.set(key, vinculosPendentes[key]); else await idb.del(key); } }
      catch (e) { toast('Não foi possível guardar o vínculo neste navegador: ' + e.message, 7000); }
    }
    fecharFontes();
    await carregarDados();
  }
  /* ---------------- toast ---------------- */
  let toastT;
  function toast(msg, ms = 4000) {
    const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), ms);
  }

  /* ---------------- login ---------------- */
  async function sha256(t) {
    if (!window.crypto?.subtle) throw new Error('Abra o app por https (Vercel/Netlify) ou localhost.');
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  window.gerarHash = async (senha) => { const h = await sha256(senha); console.log(h); return h; };

  function initLogin() {
    $('perfil').innerHTML = Object.keys(CFG.perfis).map((p) => `<option>${esc(p)}</option>`).join('');
    if (Object.keys(CFG.perfis).length === 1) { $('perfil').classList.add('hidden'); $('perfil').previousElementSibling.classList.add('hidden'); } // um perfil só: esconde a escolha
    $('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const perfil = $('perfil').value;
      try {
        const h = await sha256($('senha').value);
        if (h !== CFG.perfis[perfil]) { $('loginErro').textContent = 'Senha incorreta.'; $('senha').select(); return; }
      } catch (err) { $('loginErro').textContent = err.message; return; }
      sessionStorage.setItem(SS_SESSAO, perfil);
      $('senha').value = ''; $('loginErro').textContent = '';
      entrar(perfil);
    });
  }

  let iniciado = false;
  function entrar(perfil) {
    $('login').classList.add('hidden');
    $('app').classList.remove('hidden');
    $('perfilChip').textContent = perfil;
    if (!iniciado) { iniciado = true; initApp(); }
  }

  /* ---------------- init ---------------- */
  function initApp() {
    const onF = () => aplicar();
    ['problema', 'produto', 'lote', 'origem', 'planta', 'status'].forEach((k) => {
      st.ms[k] = criarMultiSelect($('ms' + k[0].toUpperCase() + k.slice(1)), onF);
    });
    $('fDe').addEventListener('change', (e) => { st.filtros.de = e.target.value; aplicar(); });
    $('fAte').addEventListener('change', (e) => { st.filtros.ate = e.target.value; aplicar(); });
    $('fEscopo').addEventListener('change', (e) => { st.filtros.escopo = e.target.value; aplicar(); });
    $('fFabDe').addEventListener('change', (e) => { st.filtros.fabDe = e.target.value; aplicar(); });
    $('fFabAte').addEventListener('change', (e) => { st.filtros.fabAte = e.target.value; aplicar(); });
    $('histFab').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-k]');
      if (!tr) return;
      alternarHist(tr.dataset.k); atualizarBotaoHist();
    });
    $('btnHistJpg').addEventListener('click', (e) => baixarHistorico('jpg', e.currentTarget));
    $('btnHistPdf').addEventListener('click', (e) => baixarHistorico('pdf', e.currentTarget));
    $('btnHistTodos').addEventListener('click', () => {
      const abrir = !(st.histChaves.length && st.histChaves.every((k) => st.histAbertos.has(k)));
      st.histChaves.forEach((k) => alternarHist(k, abrir)); atualizarBotaoHist();
    });
    $('fabNota').addEventListener('click', (e) => {
      if (!e.target.closest('[data-acao="ver-sem-fab"]')) return;
      st.soSemFab = true; st.busca = ''; $('busca').value = ''; st.pagina = 1; st.ordem = { k: 'data', dir: -1 };
      renderTabela();
      $('tabCount').closest('section').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('chipSemFab').addEventListener('click', () => { st.soSemFab = false; renderTabela(); });
    $('btnLimpar').addEventListener('click', () => {
      st.soSemFab = false;
      st.filtros = { de: '', ate: '', escopo: 'ambos', fabDe: '', fabAte: '' };
      $('fFabDe').value = ''; $('fFabAte').value = '';
      $('fDe').value = ''; $('fAte').value = ''; $('fEscopo').value = 'ambos';
      Object.values(st.ms).forEach((m) => m.limpar());
      aplicar();
    });
    $('btnToggleFiltros').addEventListener('click', (e) => {
      const b = $('filtrosBody'); const oculto = b.classList.toggle('hidden'); b.classList.toggle('grid', !oculto);
      e.target.textContent = oculto ? 'Mostrar' : 'Ocultar';
    });
    $('busca').addEventListener('input', (e) => { st.busca = e.target.value; st.pagina = 1; renderTabela(); });
    $('tabHead').addEventListener('click', (e) => {
      const th = e.target.closest('th'); if (!th) return;
      const k = th.dataset.k;
      st.ordem = st.ordem.k === k ? { k, dir: -st.ordem.dir } : { k, dir: k === 'data' || k === 'qtd' ? -1 : 1 };
      renderTabela();
    });
    $('pagPrev').addEventListener('click', () => { st.pagina--; renderTabela(); });
    $('pagNext').addEventListener('click', () => { st.pagina++; renderTabela(); });
    $('btnCsv').addEventListener('click', () => exportar('csv'));
    $('btnXlsx').addEventListener('click', () => exportar('xlsx'));
    $('btnAtualizar').addEventListener('click', async () => { await pedirPermissoes(); await carregarDados(); toast('Dados atualizados.'); });
    $('btnPermitirVinculo').addEventListener('click', async () => { await pedirPermissoes(); await carregarDados(); });
    $('btnFontes').addEventListener('click', abrirFontes);
    $('fecharModal').addEventListener('click', fecharFontes);
    $('modalFontes').addEventListener('click', (e) => { if (e.target.id === 'modalFontes') fecharFontes(); });
    $('btnSalvarFontes').addEventListener('click', salvarFontes);
    $('btnExemplo').addEventListener('click', async () => {
      lsSet(LS_FONTES, { ...lsGet(LS_FONTES, {}), usarExemplo: true }); fecharFontes(); await carregarDados();
    });
    $('btnPadrao').addEventListener('click', async () => {
      try { localStorage.removeItem(LS_FONTES); localStorage.removeItem(LS_ARQ); } catch { /* ignore */ }
      if (podeVincular) { try { await idb.clear(); } catch { /* ignore */ } }
      arquivosPendentes = {}; st.arquivosSessao = null; fecharFontes(); await carregarDados();
    });
    $('btnSair').addEventListener('click', () => { sessionStorage.removeItem(SS_SESSAO); location.reload(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharFontes(); });
    let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(renderGraficos, 200); });

    initGraficos();
    carregarDados();
  }

  // Entrada automática pelo SGQ: #sgq=<código de uso único>, conferido no servidor do SGQ
  async function entrarPeloSgq() {
    const m = /[#&]sgq=([\w-]+)/.exec(location.hash);
    if (!m) return false;
    history.replaceState(null, '', location.pathname + location.search); // o código sai da barra de endereço
    if (!CFG.sgq) return false;
    $('loginErro').textContent = 'Entrando pelo SGQ…';
    try {
      const r = await fetch(CFG.sgq.replace(/\/+$/, '') + '/api/tapiocas/validar', { method: 'POST', body: m[1], headers: { 'Content-Type': 'text/plain' } });
      const ok = r.ok && (await r.json()).ok;
      if (!ok) { $('loginErro').textContent = 'O acesso pelo SGQ expirou. Abra de novo pelo SGQ ou digite a senha.'; return false; }
    } catch {
      $('loginErro').textContent = 'Não foi possível confirmar o acesso pelo SGQ. Digite a senha.'; return false;
    }
    const perfil = Object.keys(CFG.perfis)[0];
    sessionStorage.setItem(SS_SESSAO, perfil);
    $('loginErro').textContent = '';
    entrar(perfil);
    return true;
  }

  initLogin();
  const sessao = sessionStorage.getItem(SS_SESSAO);
  if (sessao && CFG.perfis[sessao]) { entrar(sessao); history.replaceState(null, '', location.pathname + location.search); }
  else entrarPeloSgq();

  // exposto para testes
  window.__qc = { capturarHistorico, baixarHistorico, gerarExemplo, processarFilial, processarMatrizEntrada, processarMatrizRevisao, consolidar, parseDate, parseNum, urlParaCsv };
})();
