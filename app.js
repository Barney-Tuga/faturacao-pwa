'use strict';
/* ========= Utilitários ========= */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = n => new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(n || 0);
const num = v => parseFloat(String(v).replace(',', '.')) || 0;
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => new Date().toISOString().slice(0, 10);
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
async function hash(p) {
  if (window.crypto && crypto.subtle) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('fat$' + p));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  return 'x' + btoa(unescape(encodeURIComponent(p)));
}

/* ========= Base de dados (localStorage) ========= */
const KEY = 'fat_db_v1';
let db;
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
async function loadDB() {
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
  if (!db) {
    db = {
      users: [{ id: uid(), nome: 'Administrador', user: 'admin', pass: await hash('admin'), role: 'admin' }],
      clients: [{ id: uid(), nome: 'Consumidor Final', nif: '999999990', morada: '', telefone: '', email: '' }],
      suppliers: [], items: [], sales: [], quotes: [], purchases: [], guides: [], counters: {},
      settings: { empresa: 'A Minha Empresa, Lda', nif: '500000000', morada: '', telefone: '', email: '', rodape: 'Documento processado por computador' }
    };
    save();
  }
}
const byId = (col, id) => db[col].find(x => x.id === id);
function nextNumber(prefix) {
  const y = new Date().getFullYear(), k = prefix + y;
  db.counters[k] = (db.counters[k] || 0) + 1;
  return `${prefix} ${y}/${db.counters[k]}`;
}

/* ========= Sessão ========= */
let me = null;
const isAdmin = () => me && me.role === 'admin';

$('#loginForm').onsubmit = async e => {
  e.preventDefault();
  const u = $('#lu').value.trim().toLowerCase(), p = await hash($('#lp').value);
  const usr = db.users.find(x => x.user.toLowerCase() === u && x.pass === p);
  if (!usr) { $('#lerr').textContent = 'Utilizador ou palavra-passe inválidos'; return; }
  me = usr; sessionStorage.setItem('fat_me', usr.id);
  $('#lerr').textContent = ''; $('#lp').value = '';
  startDesktop();
};
function logout() {
  sessionStorage.removeItem('fat_me'); me = null; dock = null;
  Object.values(wins).forEach(w => w.el.remove()); wins = {};
  $('#desktop').hidden = true; $('#login').hidden = false; $('#main').innerHTML = ''; renderTasks();
}

/* ========= Gestor de janelas ========= */
let wins = {}, zTop = 10, cascade = 0;
const wrap = () => $('#wins');

function openWin(id, title, icon, render, opts = {}) {
  if (wins[id]) { showWin(id); return wins[id]; }
  const w = opts.w || 760, h = opts.h || 500;
  const node = el(`<div class="win"><div class="tb"><span>${icon}</span><b>${esc(title)}</b>
    <button data-a="min" title="Minimizar">–</button><button data-a="max" title="Maximizar">▢</button><button data-a="x" class="x" title="Fechar">✕</button></div>
    <div class="wb"></div></div>`);
  const W = wrap().clientWidth, H = wrap().clientHeight;
  const ww = Math.min(w, W - 10), hh = Math.min(h, H - 10);
  const off = (cascade++ % 8) * 28;
  node.style.cssText = `width:${ww}px;height:${hh}px;left:${Math.max(0, Math.min(40 + off, W - ww))}px;top:${Math.max(0, Math.min(20 + off, H - hh))}px`;
  wrap().appendChild(node);
  const win = { id, title, icon, el: node, body: $('.wb', node), render };
  wins[id] = win;
  node.addEventListener('pointerdown', () => focusWin(id), true);
  node.querySelector('.tb').addEventListener('click', e => {
    const a = e.target.dataset.a;
    if (a === 'min') minWin(id); else if (a === 'max') node.classList.toggle('max'); else if (a === 'x') closeWin(id);
  });
  node.querySelector('.tb').addEventListener('dblclick', e => { if (e.target.tagName !== 'BUTTON') node.classList.toggle('max'); });
  dragWin(node);
  win.refresh = () => render(win.body, win);
  render(win.body, win, opts.autoNew);
  focusWin(id); renderTasks();
  return win;
}
function dragWin(node) {
  const tb = $('.tb', node);
  tb.addEventListener('pointerdown', e => {
    if (e.target.tagName === 'BUTTON' || node.classList.contains('max')) return;
    const sx = e.clientX - node.offsetLeft, sy = e.clientY - node.offsetTop;
    tb.setPointerCapture(e.pointerId);
    const mv = ev => {
      node.style.left = Math.max(-node.offsetWidth + 80, Math.min(ev.clientX - sx, wrap().clientWidth - 80)) + 'px';
      node.style.top = Math.max(0, Math.min(ev.clientY - sy, wrap().clientHeight - 30)) + 'px';
    };
    const up = () => { tb.removeEventListener('pointermove', mv); tb.removeEventListener('pointerup', up); };
    tb.addEventListener('pointermove', mv); tb.addEventListener('pointerup', up);
  });
}
function focusWin(id) {
  Object.values(wins).forEach(w => w.el.classList.remove('active'));
  const w = wins[id]; if (!w) return;
  w.el.style.zIndex = ++zTop; w.el.classList.add('active'); renderTasks();
}
function showWin(id) { wins[id].el.classList.remove('min'); focusWin(id); }
function minWin(id) { wins[id].el.classList.add('min'); wins[id].el.classList.remove('active'); renderTasks(); }
function closeWin(id) { wins[id].el.remove(); delete wins[id]; renderTasks(); }
function renderTasks() {
  const t = $('#tasks'); t.innerHTML = '';
  $('#taskbar').hidden = !Object.keys(wins).length;
  Object.values(wins).forEach(w => {
    const b = el(`<button class="${w.el.classList.contains('active') ? 'on' : ''}">${w.icon} ${esc(w.title)}</button>`);
    b.onclick = () => (w.el.classList.contains('active') && !w.el.classList.contains('min')) ? minWin(w.id) : showWin(w.id);
    t.appendChild(b);
  });
}
const refreshAll = () => { Object.values(wins).forEach(w => w.refresh && w.refresh()); if (dock) dock.refresh(); };

/* ========= Modal dentro de janela ========= */
function modal(body, title, content, buttons) {
  const m = el(`<div class="modal"><div><h3>${esc(title)}</h3><div class="mc"></div><div class="foot"></div></div></div>`);
  $('.mc', m).appendChild(content);
  const f = $('.foot', m);
  buttons.forEach(([label, cls, fn]) => {
    const b = el(`<button class="btn ${cls || ''}" type="button">${label}</button>`);
    b.onclick = () => fn(m); f.appendChild(b);
  });
  body.appendChild(m);
  const first = $('input,select,textarea', m); if (first) first.focus();
  return m;
}
const confirmBox = (body, msg, ok) => modal(body, 'Confirmar', el(`<p>${esc(msg)}</p>`), [
  ['Cancelar', '', m => m.remove()], ['Confirmar', 'pri', m => { m.remove(); ok(); }]]);

/* ========= CRUD genérico ========= */
function formHTML(fields, data) {
  return fields.map(f => {
    const v = data[f.k] ?? f.def ?? '';
    let input;
    if (f.t === 'select') {
      const opts = typeof f.opts === 'function' ? f.opts() : f.opts;
      input = `<select name="${f.k}">${opts.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>`;
    } else if (f.t === 'textarea') input = `<textarea name="${f.k}" rows="2">${esc(v)}</textarea>`;
    else input = `<input name="${f.k}" type="${f.t || 'text'}" value="${f.t === 'password' ? '' : esc(v)}" ${f.req ? 'required' : ''} ${f.t === 'number' ? 'step="any"' : ''} ${f.ph ? `placeholder="${esc(f.ph)}"` : ''}>`;
    return `<label class="${f.full ? 'full' : ''}">${esc(f.l)}${f.req ? ' *' : ''}${input}</label>`;
  }).join('');
}
function readForm(form, fields) {
  const o = {};
  fields.forEach(f => { const v = form.elements[f.k].value; o[f.k] = f.t === 'number' ? num(v) : v.trim ? v.trim() : v; });
  return o;
}

function crud(cfg) {
  return (body, win, autoNew) => {
    body.innerHTML = `<div class="bar"><input class="search" placeholder="🔍 Pesquisar..."><button class="btn pri" data-new>＋ Novo</button></div><div class="tbl"></div>`;
    const search = $('.search', body), tbl = $('.tbl', body);
    const draw = () => {
      const q = search.value.toLowerCase();
      const rows = db[cfg.key].filter(r => !q || cfg.cols.some(c => String(c.get ? c.get(r) : r[c.k] ?? '').toLowerCase().includes(q)));
      if (!rows.length) { tbl.innerHTML = '<div class="empty">Sem registos</div>'; return; }
      tbl.innerHTML = `<table><thead><tr>${cfg.cols.map(c => `<th class="${c.r ? 'r' : ''}">${esc(c.l)}</th>`).join('')}<th></th></tr></thead><tbody>${rows.map(r => `<tr data-id="${r.id}">${cfg.cols.map(c => `<td class="${c.r ? 'r' : ''} ${c.cls ? c.cls(r) : ''}">${c.fmt ? c.fmt(r) : esc(r[c.k])}</td>`).join('')}<td class="act"><button class="btn sm" data-e>✏️</button> ${isAdmin() || !cfg.adminDel ? '<button class="btn sm dan" data-d>🗑</button>' : ''}</td></tr>`).join('')}</tbody></table>`;
    };
    const edit = (rec) => {
      const isNew = !rec; const data = rec ? { ...rec } : {};
      const form = el(`<form class="grid">${formHTML(cfg.fields, data)}</form>`);
      modal(body, (isNew ? 'Novo ' : 'Editar ') + cfg.single, form, [
        ['Cancelar', '', m => m.remove()],
        ['Guardar', 'pri', async m => {
          if (!form.reportValidity()) return;
          const o = readForm(form, cfg.fields);
          if (cfg.before) { const err = await cfg.before(o, rec); if (err) { alert(err); return; } }
          if (isNew) db[cfg.key].push({ id: uid(), ...o }); else Object.assign(rec, o);
          save(); m.remove(); refreshAll();
        }]]);
    };
    body.onclick = e => {
      if (e.target.closest('[data-new]')) return edit();
      const tr = e.target.closest('tr[data-id]'); if (!tr) return;
      const rec = byId(cfg.key, tr.dataset.id);
      if (e.target.closest('[data-e]')) edit(rec);
      if (e.target.closest('[data-d]')) confirmBox(body, 'Eliminar este registo?', () => {
        if (cfg.canDelete) { const err = cfg.canDelete(rec); if (err) return alert(err); }
        db[cfg.key] = db[cfg.key].filter(x => x.id !== rec.id); save(); refreshAll();
      });
    };
    search.oninput = draw; draw();
    if (autoNew) edit();
  };
}

const IVA = [['23', '23%'], ['13', '13%'], ['6', '6%'], ['0', 'Isento']];
const partyFields = [
  { k: 'nome', l: 'Nome', req: true, full: true }, { k: 'nif', l: 'NIF' }, { k: 'telefone', l: 'Telefone' },
  { k: 'email', l: 'Email', t: 'email' }, { k: 'morada', l: 'Morada', full: true }
];
const partyCols = [{ l: 'Nome', k: 'nome' }, { l: 'NIF', k: 'nif' }, { l: 'Telefone', k: 'telefone' }, { l: 'Email', k: 'email' }, { l: 'Morada', k: 'morada' }];

const clientsWin = crud({ key: 'clients', single: 'Cliente', fields: partyFields, cols: partyCols,
  canDelete: r => db.sales.concat(db.quotes, db.guides).some(d => d.partyId === r.id) ? 'Cliente com documentos associados.' : '' });
const suppliersWin = crud({ key: 'suppliers', single: 'Fornecedor', fields: partyFields, cols: partyCols,
  canDelete: r => db.purchases.some(d => d.partyId === r.id) ? 'Fornecedor com compras associadas.' : '' });
const itemsWin = crud({
  key: 'items', single: 'Artigo',
  fields: [
    { k: 'codigo', l: 'Código', req: true }, { k: 'nome', l: 'Descrição', req: true },
    { k: 'categoria', l: 'Categoria' }, { k: 'unidade', l: 'Unidade', def: 'un' },
    { k: 'preco', l: 'Preço s/ IVA (€)', t: 'number', req: true, def: 0 },
    { k: 'iva', l: 'IVA', t: 'select', opts: IVA, def: '23' },
    { k: 'stock', l: 'Stock', t: 'number', def: 0 }, { k: 'stockMin', l: 'Stock mínimo', t: 'number', def: 0 }
  ],
  cols: [
    { l: 'Código', k: 'codigo' }, { l: 'Descrição', k: 'nome' }, { l: 'Categoria', k: 'categoria' },
    { l: 'Preço s/IVA', r: 1, fmt: r => eur(r.preco), get: r => r.preco }, { l: 'IVA', fmt: r => r.iva + '%', get: r => r.iva },
    { l: 'Stock', r: 1, k: 'stock', cls: r => r.stock <= r.stockMin ? 'low' : '' }
  ],
  before: (o, rec) => db.items.some(i => i.codigo === o.codigo && (!rec || i.id !== rec.id)) ? 'Código já existe.' : ''
});
const usersWin = (body) => {
  if (!isAdmin()) { body.innerHTML = '<div class="empty">Sem permissão.</div>'; return; }
  crud({
    key: 'users', single: 'Funcionário',
    fields: [
      { k: 'nome', l: 'Nome', req: true, full: true }, { k: 'user', l: 'Utilizador', req: true },
      { k: 'role', l: 'Perfil', t: 'select', opts: [['vendedor', 'Vendedor'], ['admin', 'Administrador']], def: 'vendedor' },
      { k: 'pass', l: 'Palavra-passe (vazio = manter)', t: 'password' }
    ],
    cols: [{ l: 'Nome', k: 'nome' }, { l: 'Utilizador', k: 'user' }, { l: 'Perfil', k: 'role' }],
    async before(o, rec) {
      if (db.users.some(u => u.user.toLowerCase() === o.user.toLowerCase() && (!rec || u.id !== rec.id))) return 'Utilizador já existe.';
      if (!rec && !o.pass) return 'Defina uma palavra-passe.';
      if (o.pass) o.pass = await hash(o.pass); else delete o.pass;
      if (rec && rec.role === 'admin' && o.role !== 'admin' && db.users.filter(u => u.role === 'admin').length < 2) return 'Tem de existir pelo menos um administrador.';
    },
    canDelete: r => r.id === me.id ? 'Não pode eliminar a sua própria conta.' : (r.role === 'admin' && db.users.filter(u => u.role === 'admin').length < 2 ? 'Último administrador.' : '')
  })(body);
};

/* ========= Documentos ========= */
function calcLines(lines) {
  let sub = 0, iva = 0; const byRate = {};
  lines.forEach(l => {
    const base = r2(num(l.qty) * num(l.preco) * (1 - num(l.desc) / 100));
    const v = r2(base * num(l.iva) / 100);
    sub += base; iva += v; byRate[l.iva] = byRate[l.iva] || { base: 0, iva: 0 };
    byRate[l.iva].base += base; byRate[l.iva].iva += v; l._total = base;
  });
  return { sub: r2(sub), iva: r2(iva), total: r2(sub + iva), byRate };
}
function applyStock(doc, sign) {
  if (!doc.stock) return;
  doc.lines.forEach(l => { const it = l.itemId && byId('items', l.itemId); if (it) it.stock = r2(num(it.stock) + sign * doc.stock * num(l.qty)); });
}

const DOCS = {
  sales: { key: 'sales', title: 'Vendas', single: 'Fatura', prefix: 'FT', party: 'clients', partyL: 'Cliente', stock: -1, pay: true },
  quotes: { key: 'quotes', title: 'Orçamentos', single: 'Orçamento', prefix: 'OR', party: 'clients', partyL: 'Cliente', stock: 0, convert: true },
  purchases: { key: 'purchases', title: 'Compras', single: 'Compra', prefix: 'FC', party: 'suppliers', partyL: 'Fornecedor', stock: 1, ref: true },
  guides: { key: 'guides', title: 'Guias de Transporte', single: 'Guia de Transporte', prefix: 'GT', party: 'clients', partyL: 'Destinatário', stock: 0, transport: true }
};

function docModule(cfg) {
  return (body, win, autoNew) => {
    const list = () => {
      body.innerHTML = `<div class="bar"><input class="search" placeholder="🔍 Pesquisar..."><button class="btn pri" data-new>＋ Nova</button></div><div class="tbl"></div>`;
      const tbl = $('.tbl', body), search = $('.search', body);
      const draw = () => {
        const q = search.value.toLowerCase();
        const rows = db[cfg.key].filter(d => !q || (d.numero + ' ' + (byId(cfg.party, d.partyId)?.nome || '') + ' ' + d.data).toLowerCase().includes(q)).slice().reverse();
        if (!rows.length) { tbl.innerHTML = '<div class="empty">Sem documentos</div>'; return; }
        tbl.innerHTML = `<table><thead><tr><th>Número</th><th>Data</th><th>${cfg.partyL}</th>${cfg.pay ? '<th>Pagamento</th>' : ''}<th class="r">Total</th><th></th></tr></thead><tbody>${rows.map(d => `<tr data-id="${d.id}"><td>${esc(d.numero)}</td><td>${esc(d.data)}</td><td>${esc(byId(cfg.party, d.partyId)?.nome || '—')}</td>${cfg.pay ? `<td><span class="tag">${esc(d.pagamento || '')}</span></td>` : ''}<td class="r">${eur(calcLines(d.lines).total)}</td><td class="act"><button class="btn sm" data-p title="Imprimir">🖨</button> ${cfg.convert ? '<button class="btn sm" data-c title="Converter em fatura">➜FT</button> ' : ''}<button class="btn sm" data-e>✏️</button> ${isAdmin() ? '<button class="btn sm dan" data-d>🗑</button>' : ''}</td></tr>`).join('')}</tbody></table>`;
      };
      search.oninput = draw; draw();
      body.onclick = e => {
        if (e.target.closest('[data-new]')) return editor();
        const tr = e.target.closest('tr[data-id]'); if (!tr) return;
        const d = byId(cfg.key, tr.dataset.id);
        if (e.target.closest('[data-p]')) printDoc(cfg, d);
        else if (e.target.closest('[data-e]')) editor(d);
        else if (e.target.closest('[data-c]')) confirmBox(body, 'Converter este orçamento em fatura?', () => {
          const s = { id: uid(), numero: nextNumber('FT'), data: today(), partyId: d.partyId, notas: 'Ref. ' + d.numero, pagamento: 'Numerário', lines: JSON.parse(JSON.stringify(d.lines)), stock: -1, user: me.nome };
          db.sales.push(s); applyStock(s, 1); save(); refreshAll();
          alert('Fatura ' + s.numero + ' criada.');
        });
        else if (e.target.closest('[data-d]')) confirmBox(body, 'Eliminar este documento? O stock será revertido.', () => {
          applyStock(d, -1); db[cfg.key] = db[cfg.key].filter(x => x.id !== d.id); save(); refreshAll();
        });
      };
    };

    const editor = (rec) => {
      const d = rec ? JSON.parse(JSON.stringify(rec)) : { data: today(), lines: [], pagamento: 'Numerário', partyId: db[cfg.party][0]?.id || '' };
      if (!d.lines.length) d.lines.push(newLine());
      const parties = db[cfg.party];
      const extra = (cfg.pay ? `<label>Pagamento<select name="pagamento">${['Numerário', 'Multibanco', 'Transferência', 'Cheque', 'Crédito'].map(p => `<option ${p === d.pagamento ? 'selected' : ''}>${p}</option>`).join('')}</select></label>` : '')
        + (cfg.ref ? `<label>Nº doc. fornecedor<input name="ref" value="${esc(d.ref || '')}"></label>` : '')
        + (cfg.transport ? `<label>Matrícula<input name="matricula" value="${esc(d.matricula || '')}"></label><label>Data/hora transporte<input name="dataTransporte" type="datetime-local" value="${esc(d.dataTransporte || '')}"></label><label class="full">Local de carga<input name="origem" value="${esc(d.origem || db.settings.morada || '')}"></label><label class="full">Local de descarga<input name="destino" value="${esc(d.destino || '')}"></label>` : '');
      body.innerHTML = `<form class="ed"><div class="grid">
        <label>${cfg.partyL}<select name="partyId">${parties.map(p => `<option value="${p.id}" ${p.id === d.partyId ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label>
        <label>Data<input type="date" name="data" value="${d.data}" required></label>${extra}
        <label class="full">Notas<textarea name="notas" rows="2">${esc(d.notas || '')}</textarea></label></div>
        <h4>Linhas</h4><table class="lines"><thead><tr><th style="width:24%">Artigo</th><th>Descrição</th><th style="width:70px">Qtd</th><th style="width:90px">Preço</th><th style="width:60px">Desc%</th><th style="width:80px">IVA</th><th class="r" style="width:80px">Total</th><th></th></tr></thead><tbody></tbody></table>
        <button type="button" class="btn sm" data-add>＋ Linha</button>
        <div class="totals"></div>
        <div class="foot"><button type="button" class="btn" data-cancel>Cancelar</button><button type="submit" class="btn pri">Guardar</button></div></form>`;
      const form = $('form', body), tb = $('tbody', body);
      const totals = () => {
        const t = calcLines(d.lines);
        $('.totals', body).innerHTML = `<div><span>Subtotal</span><span>${eur(t.sub)}</span></div><div><span>IVA</span><span>${eur(t.iva)}</span></div><div class="g"><span>TOTAL</span><span>${eur(t.total)}</span></div>`;
        [...tb.rows].forEach((tr, i) => $('.lt', tr).textContent = eur(d.lines[i]._total));
      };
      const rows = () => {
        tb.innerHTML = d.lines.map((l, i) => `<tr data-i="${i}"><td><select data-f="itemId"><option value="">— livre —</option>${db.items.map(it => `<option value="${it.id}" ${it.id === l.itemId ? 'selected' : ''}>${esc(it.codigo)} · ${esc(it.nome)}</option>`).join('')}</select></td>
          <td><input data-f="desc_" value="${esc(l.descricao || '')}"></td><td><input data-f="qty" type="number" step="any" value="${l.qty}"></td><td><input data-f="preco" type="number" step="any" value="${l.preco}"></td>
          <td><input data-f="desc" type="number" step="any" value="${l.desc}"></td><td><select data-f="iva">${IVA.map(([v, t]) => `<option value="${v}" ${String(l.iva) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
          <td class="r lt"></td><td><button type="button" class="btn sm dan" data-rm>✕</button></td></tr>`).join('');
        totals();
      };
      tb.addEventListener('input', e => {
        const tr = e.target.closest('tr'), l = d.lines[tr.dataset.i], f = e.target.dataset.f;
        if (f === 'itemId') {
          l.itemId = e.target.value; const it = byId('items', l.itemId);
          if (it) { l.descricao = it.nome; l.preco = it.preco; l.iva = it.iva; $('[data-f=desc_]', tr).value = it.nome; $('[data-f=preco]', tr).value = it.preco; $('[data-f=iva]', tr).value = it.iva; }
        } else if (f === 'desc_') l.descricao = e.target.value; else l[f] = e.target.value;
        totals();
      });
      tb.addEventListener('click', e => { if (e.target.closest('[data-rm]')) { d.lines.splice(e.target.closest('tr').dataset.i, 1); if (!d.lines.length) d.lines.push(newLine()); rows(); } });
      $('[data-add]', body).onclick = () => { d.lines.push(newLine()); rows(); };
      $('[data-cancel]', body).onclick = () => win.refresh();
      form.onsubmit = e => {
        e.preventDefault();
        const lines = d.lines.filter(l => l.itemId || l.descricao).map(l => ({ ...l, qty: num(l.qty), preco: num(l.preco), desc: num(l.desc), iva: String(l.iva) }));
        if (!lines.length) return alert('Adicione pelo menos uma linha.');
        const out = { ...d, lines };
        [...form.elements].forEach(x => { if (x.name) out[x.name] = x.value; });
        out.lines.forEach(l => delete l._total);
        out.stock = cfg.stock; out.user = d.user || me.nome;
        if (rec) { applyStock(rec, -1); Object.assign(rec, out); applyStock(rec, 1); }
        else { out.id = uid(); out.numero = nextNumber(cfg.prefix); db[cfg.key].push(out); applyStock(out, 1); }
        save(); refreshAll();
        if (confirm('Guardado como ' + (rec || out).numero + '. Imprimir?')) printDoc(cfg, rec || out);
      };
      rows();
    };
    autoNew ? editor() : list();
  };
}
const newLine = () => ({ itemId: '', descricao: '', qty: 1, preco: 0, desc: 0, iva: '23' });

function printDoc(cfg, d) {
  const s = db.settings, p = byId(cfg.party, d.partyId) || {}, t = calcLines(d.lines);
  const w = window.open('', '_blank');
  if (!w) return alert('Permita pop-ups para imprimir.');
  const rowsH = d.lines.map(l => `<tr><td>${esc(l.descricao)}</td><td class="r">${l.qty}</td><td class="r">${eur(l.preco)}</td><td class="r">${l.desc || 0}%</td><td class="r">${l.iva}%</td><td class="r">${eur(l._total)}</td></tr>`).join('');
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(d.numero)}</title><style>
  body{font:13px Arial;margin:30px;color:#111}h1{margin:0;font-size:22px}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border-bottom:1px solid #ccc;padding:5px;text-align:left}th{background:#eee}.r{text-align:right}
  .top{display:flex;justify-content:space-between}.tot{margin:14px 0 0 auto;width:250px}.tot div{display:flex;justify-content:space-between}.g{font-weight:bold;font-size:16px;border-top:2px solid #000}footer{margin-top:40px;font-size:11px;color:#555;text-align:center}
  @media print{button{display:none}}</style></head><body><button onclick="print()">Imprimir</button>
  <div class="top"><div><h1>${esc(s.empresa)}</h1>NIF ${esc(s.nif)}<br>${esc(s.morada)}<br>${esc(s.telefone)} ${esc(s.email)}</div>
  <div style="text-align:right"><h1>${esc(cfg.single)}</h1><b>${esc(d.numero)}</b><br>Data: ${esc(d.data)}${d.ref ? '<br>Ref: ' + esc(d.ref) : ''}</div></div><hr>
  <b>${esc(cfg.partyL)}:</b> ${esc(p.nome || '—')}<br>NIF: ${esc(p.nif || '')}<br>${esc(p.morada || '')}
  ${cfg.transport ? `<p><b>Carga:</b> ${esc(d.origem)}<br><b>Descarga:</b> ${esc(d.destino)}<br><b>Matrícula:</b> ${esc(d.matricula)} &nbsp; <b>Início:</b> ${esc(d.dataTransporte)}</p>` : ''}
  <table><thead><tr><th>Descrição</th><th class="r">Qtd</th><th class="r">Preço</th><th class="r">Desc.</th><th class="r">IVA</th><th class="r">Total</th></tr></thead><tbody>${rowsH}</tbody></table>
  <div class="tot"><div><span>Subtotal</span><span>${eur(t.sub)}</span></div>${Object.entries(t.byRate).map(([r, v]) => `<div><span>IVA ${r}% s/ ${eur(v.base)}</span><span>${eur(v.iva)}</span></div>`).join('')}<div class="g"><span>TOTAL</span><span>${eur(t.total)}</span></div></div>
  ${d.pagamento ? `<p>Pagamento: ${esc(d.pagamento)}</p>` : ''}${d.notas ? `<p>Notas: ${esc(d.notas)}</p>` : ''}
  <footer>${esc(s.rodape)} · Emitido por ${esc(d.user || '')}</footer></body></html>`);
  w.document.close();
}

/* ========= POS ========= */
let cart = [];
function posWin(body, win) {
  body.style.padding = '8px';
  body.innerHTML = `<div class="pos"><div class="cat"><div class="bar"><input class="search" placeholder="🔍 Código ou nome (Enter adiciona)"></div><div class="prods"></div></div>
    <div class="cart"><select class="cli">${db.clients.map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select><div class="items"></div><div class="big"></div>
    <div class="bar"><button class="btn" data-clear>Limpar</button><button class="btn pri" data-pay style="flex:1">💶 Pagar</button></div></div></div>`;
  const prods = $('.prods', body), search = $('.search', body);
  const drawProds = () => {
    const q = search.value.toLowerCase();
    const arr = db.items.filter(i => !q || (i.codigo + ' ' + i.nome + ' ' + (i.categoria || '')).toLowerCase().includes(q));
    prods.innerHTML = arr.map(i => `<div class="prod" data-id="${i.id}">${esc(i.nome)}<b>${eur(i.preco * (1 + num(i.iva) / 100))}</b><small>${esc(i.codigo)} · stock ${i.stock}</small></div>`).join('') || '<div class="empty">Sem artigos</div>';
  };
  const total = () => calcLines(cart.map(c => ({ qty: c.qty, preco: c.item.preco, desc: 0, iva: c.item.iva }))).total;
  const drawCart = () => {
    $('.items', body).innerHTML = cart.map((c, i) => `<div class="it" data-i="${i}"><span class="n">${esc(c.item.nome)}<br><small>${eur(c.item.preco * (1 + num(c.item.iva) / 100))}</small></span><button class="btn sm" data-m>−</button><b>${c.qty}</b><button class="btn sm" data-p>+</button><button class="btn sm dan" data-x>✕</button></div>`).join('') || '<div class="empty">Carrinho vazio</div>';
    $('.big', body).textContent = eur(total());
  };
  const add = it => { const c = cart.find(x => x.item.id === it.id); if (c) c.qty++; else cart.push({ item: it, qty: 1 }); drawCart(); };
  prods.onclick = e => { const p = e.target.closest('.prod'); if (p) add(byId('items', p.dataset.id)); };
  search.oninput = drawProds;
  search.onkeydown = e => { if (e.key === 'Enter') { const it = db.items.find(i => i.codigo.toLowerCase() === search.value.toLowerCase()) || (db.items.filter(i => i.nome.toLowerCase().includes(search.value.toLowerCase()))[0]); if (it && search.value) { add(it); search.value = ''; drawProds(); } } };
  $('.items', body).onclick = e => {
    const r = e.target.closest('.it'); if (!r) return; const c = cart[r.dataset.i];
    if (e.target.closest('[data-p]')) c.qty++; else if (e.target.closest('[data-m]')) { if (--c.qty <= 0) cart.splice(r.dataset.i, 1); } else if (e.target.closest('[data-x]')) cart.splice(r.dataset.i, 1);
    drawCart();
  };
  $('[data-clear]', body).onclick = () => { cart = []; drawCart(); };
  $('[data-pay]', body).onclick = () => {
    if (!cart.length) return;
    const tot = total();
    const f = el(`<form class="grid" onsubmit="return false"><label class="full">Total a pagar<input value="${eur(tot)}" readonly style="font-size:22px;font-weight:700"></label>
      <label>Método<select name="m"><option>Numerário</option><option>Multibanco</option></select></label><label>Valor entregue<input name="v" type="number" step="any" value="${tot}"></label>
      <label class="full">Troco<input name="t" readonly value="${eur(0)}" style="font-size:18px"></label></form>`);
    const upd = () => f.elements.t.value = eur(Math.max(0, num(f.elements.v.value) - tot));
    f.addEventListener('input', upd);
    modal(body, 'Pagamento', f, [['Cancelar', '', m => m.remove()], ['Finalizar', 'pri', m => {
      if (f.elements.m.value === 'Numerário' && num(f.elements.v.value) < tot) return alert('Valor entregue insuficiente.');
      const s = { id: uid(), numero: nextNumber('FS'), data: today(), partyId: $('.cli', body).value, pagamento: f.elements.m.value, notas: 'POS', stock: -1, user: me.nome, pos: true,
        lines: cart.map(c => ({ itemId: c.item.id, descricao: c.item.nome, qty: c.qty, preco: c.item.preco, desc: 0, iva: String(c.item.iva) })) };
      db.sales.push(s); applyStock(s, 1); save(); cart = []; m.remove(); refreshAll();
      if (confirm('Venda ' + s.numero + ' registada. Imprimir talão?')) printDoc({ ...DOCS.sales, single: 'Fatura Simplificada' }, s);
    }]]);
  };
  drawProds(); drawCart();
}

/* ========= Painel, Definições ========= */
function dashWin(body) {
  const d = today(), m = d.slice(0, 7);
  const sum = arr => r2(arr.reduce((a, x) => a + calcLines(x.lines).total, 0));
  const low = db.items.filter(i => i.stock <= i.stockMin);
  const top = {}; db.sales.forEach(s => s.lines.forEach(l => top[l.descricao] = (top[l.descricao] || 0) + l.qty));
  const topArr = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5);
  body.innerHTML = `<div class="cards">
    <div class="card"><small>Vendas hoje</small><b>${eur(sum(db.sales.filter(s => s.data === d)))}</b></div>
    <div class="card"><small>Vendas do mês</small><b>${eur(sum(db.sales.filter(s => s.data.startsWith(m))))}</b></div>
    <div class="card"><small>Compras do mês</small><b>${eur(sum(db.purchases.filter(s => s.data.startsWith(m))))}</b></div>
    <div class="card"><small>Clientes / Fornecedores / Artigos</small><b>${db.clients.length} / ${db.suppliers.length} / ${db.items.length}</b></div></div>
    <h4>⚠️ Stock baixo (${low.length})</h4>${low.length ? `<table><tbody>${low.map(i => `<tr><td>${esc(i.codigo)}</td><td>${esc(i.nome)}</td><td class="r low">${i.stock}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Tudo em ordem</div>'}
    <h4>🏆 Artigos mais vendidos</h4>${topArr.length ? `<table><tbody>${topArr.map(([n, q]) => `<tr><td>${esc(n)}</td><td class="r">${q}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Sem vendas</div>'}`;
}
function settingsWin(body) {
  if (!isAdmin()) { body.innerHTML = '<div class="empty">Sem permissão.</div>'; return; }
  const F = [{ k: 'empresa', l: 'Empresa', full: 1 }, { k: 'nif', l: 'NIF' }, { k: 'telefone', l: 'Telefone' }, { k: 'email', l: 'Email' }, { k: 'morada', l: 'Morada', full: 1 }, { k: 'rodape', l: 'Rodapé dos documentos', full: 1 }];
  body.innerHTML = `<form class="grid">${formHTML(F, db.settings)}</form><div class="foot" style="justify-content:flex-start"><button class="btn pri" data-s>Guardar</button><button class="btn" data-exp>⬇ Exportar backup</button><button class="btn" data-imp>⬆ Importar backup</button><button class="btn dan" data-reset>Apagar tudo</button></div>`;
  $('[data-s]', body).onclick = () => { Object.assign(db.settings, readForm($('form', body), F)); save(); alert('Guardado.'); };
  $('[data-exp]', body).onclick = () => { const a = el('<a></a>'); a.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: 'application/json' })); a.download = `backup-${today()}.json`; a.click(); };
  $('[data-imp]', body).onclick = () => { const i = el('<input type="file" accept=".json">'); i.onchange = async () => { try { const n = JSON.parse(await i.files[0].text()); if (!n.users || !n.items) throw 0; db = n; save(); alert('Importado. Faça login novamente.'); location.reload(); } catch { alert('Ficheiro inválido.'); } }; i.click(); };
  $('[data-reset]', body).onclick = () => confirmBox(body, 'Apagar TODOS os dados? Irreversível.', () => { localStorage.removeItem(KEY); sessionStorage.clear(); location.reload(); });
}
function passWin(body) {
  const f = el(`<form class="grid"><label class="full">Palavra-passe atual<input type="password" name="a" required></label><label class="full">Nova palavra-passe<input type="password" name="n" required minlength="4"></label><div class="foot full"><button class="btn pri">Alterar</button></div></form>`);
  f.onsubmit = async e => { e.preventDefault(); if (await hash(f.elements.a.value) !== me.pass) return alert('Palavra-passe atual errada.'); me.pass = await hash(f.elements.n.value); save(); f.reset(); alert('Alterada.'); };
  body.innerHTML = ''; body.appendChild(f);
}

/* ========= Aplicações, separadores e barra superior ========= */
const APPS = [
  { id: 'dash', n: 'Painel', i: '📊', r: dashWin },
  { id: 'pos', n: 'POS', i: '🛒', r: posWin, w: 900, h: 560, noTab: true },
  { id: 'sales', n: 'Vendas', i: '🧾', r: docModule(DOCS.sales), w: 860, h: 540, add: 'Venda' },
  { id: 'quotes', n: 'Orçamentos', i: '📝', r: docModule(DOCS.quotes), w: 860, h: 540, add: 'Orçamento' },
  { id: 'purchases', n: 'Compras', i: '📦', r: docModule(DOCS.purchases), w: 860, h: 540, add: 'Compra' },
  { id: 'guides', n: 'Guias de Transporte', i: '🚚', r: docModule(DOCS.guides), w: 860, h: 540, add: 'Guia' },
  { id: 'clients', n: 'Clientes', i: '👥', r: clientsWin, w: 640, h: 460, add: 'Cliente' },
  { id: 'suppliers', n: 'Fornecedores', i: '🏭', r: suppliersWin, w: 640, h: 460, add: 'Fornecedor' },
  { id: 'items', n: 'Artigos', i: '🏷️', r: itemsWin, w: 700, h: 480, add: 'Artigo' },
  { id: 'users', n: 'Funcionários', i: '🪪', r: usersWin, admin: true },
  { id: 'settings', n: 'Definições', i: '⚙️', r: settingsWin, admin: true }
];
const appOf = id => APPS.find(x => x.id === id);
const openApp = id => { const a = appOf(id); openWin(id, a.n, a.i, a.r, { w: a.w, h: a.h }); };
const openNew = id => { const a = appOf(id); openWin('new-' + id, '＋ ' + a.add, a.i, a.r, { w: a.w, h: a.h, autoNew: true }); };

let dock = null, tabId = 'dash';
function showTab(id) {
  tabId = id;
  const a = appOf(id), main = $('#main');
  dock = { id, refresh() { main.onclick = null; main.innerHTML = ''; a.r(main, dock); } };
  dock.refresh();
  [...$('#tabs').children].forEach(b => b.classList.toggle('on', b.dataset.id === id));
}

function startDesktop() {
  $('#login').hidden = true; $('#desktop').hidden = false;
  $('#user').textContent = '👤 ' + me.nome;
  const apps = APPS.filter(a => !a.admin || isAdmin());
  $('#actions').innerHTML = '<button class="posbtn" data-pos>🛒 POS</button>' + apps.filter(a => a.add).map(a => `<button data-new="${a.id}">＋ ${a.add}</button>`).join('');
  $('#tabs').innerHTML = apps.filter(a => !a.noTab).map(a => `<button data-id="${a.id}">${a.i} ${a.n}</button>`).join('');
  placeWins(); showTab('dash');
}
function placeWins() { $('#wins').style.top = $('#tabs').getBoundingClientRect().bottom + 'px'; }
addEventListener('resize', placeWins);
$('#actions').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.pos !== undefined) openApp('pos'); else openNew(b.dataset.new);
};
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.id); };
$('#passbtn').onclick = () => openWin('pass', 'Palavra-passe', '🔑', passWin, { w: 380, h: 300 });
$('#outbtn').onclick = logout;

(async () => {
  await loadDB();
  const sid = sessionStorage.getItem('fat_me');
  if (sid && byId('users', sid)) { me = byId('users', sid); startDesktop(); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
