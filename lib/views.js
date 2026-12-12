'use strict';
// All the HTML. "S" is the mode: { live: true } for the web app, { live: false } for the
// static report.html / payments.html snapshot files (no buttons, links point to those files).
const { norm, isPaid, invoicePayments, findCustomer, customerStats } = require('./store');

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const money = n => Number(n).toFixed(2);
const qtyFmt = n => String(Number(n));
const slug = s => norm(s).replace(/[^A-Z0-9]+/g, '-');
const today = () => new Date().toLocaleDateString('en-CA');
const enc = encodeURIComponent;

function urls(S) {
  return S.live
    ? {
        invoices: '/invoices', payments: '/payments',
        invoice: n => `/invoices/${enc(n)}`, salesOrder: n => `/sales-orders/${enc(n)}`,
        customer: id => `/customers/${enc(id)}`, payment: id => `/payments#${id}`,
        paidSec: '/invoices#paid-section', unpaidSec: '/invoices#unpaid-section',
      }
    : {
        invoices: 'report.html', payments: 'payments.html',
        invoice: n => `report.html#inv-${slug(n)}`, payment: id => `payments.html#${id}`,
        paidSec: 'report.html#paid-section', unpaidSec: 'report.html#unpaid-section',
      };
}

const css = `
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", Helvetica, Arial, sans-serif; font-size: 14px; color: #333; background: #f5f6fa; }

  /* left menu */
  .sidebar { position: fixed; top: 0; left: 0; bottom: 0; width: 210px; background: #2d2f3e; color: #c9ccd8; }
  .brand { height: 56px; display: flex; align-items: center; padding: 0 20px; font-size: 17px; font-weight: 600; color: #fff; border-bottom: 1px solid #3c3f52; }
  .brand span { display: inline-block; width: 26px; height: 26px; border-radius: 6px; background: #3b82f6; margin-right: 10px; text-align: center; line-height: 26px; font-size: 14px; }
  .menu { list-style: none; margin: 12px 0; padding: 0; }
  .menu a { display: block; padding: 10px 20px; color: #c9ccd8; text-decoration: none; border-left: 3px solid transparent; }
  .menu a:hover { background: #3a3d50; color: #fff; border-left-color: #3b82f6; }
  .menu a.active { background: #3a3d50; color: #fff; border-left-color: #3b82f6; font-weight: 600; }
  .menu a.sub { padding-left: 36px; font-size: 13px; }
  .menu .count { float: right; background: #444864; color: #fff; border-radius: 10px; padding: 0 8px; font-size: 12px; line-height: 18px; margin-top: 2px; }

  /* top bar + content */
  .main { margin-left: 210px; }
  .topbar { height: 56px; background: #fff; border-bottom: 1px solid #e3e5ec; display: flex; align-items: center; justify-content: space-between; padding: 0 28px; }
  .topbar .search { background: #f1f2f7; border: 1px solid #e3e5ec; border-radius: 4px; padding: 6px 12px; width: 280px; color: #999; font-size: 13px; }
  .topbar .org { color: #666; font-size: 13px; }
  .content { padding: 24px 28px 48px; max-width: 1100px; }
  h1 { font-size: 22px; font-weight: 600; margin: 0 0 4px; }
  .hint { color: #888; font-size: 13px; margin: 0 0 20px; }
  .pagehead { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
  .actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .crumb { font-size: 13px; margin-bottom: 8px; }

  /* buttons + forms */
  .btn { display: inline-block; padding: 8px 14px; border-radius: 4px; border: 1px solid #cfd3de; background: #fff; color: #333; font: inherit; font-size: 13px; cursor: pointer; text-decoration: none; }
  .btn:hover { background: #f3f5fa; text-decoration: none; }
  .btn.primary { background: #3b82f6; border-color: #3b82f6; color: #fff; }
  .btn.primary:hover { background: #2f6fdc; }
  .btn.small { padding: 4px 10px; }
  .form { padding: 18px; }
  .row { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 14px; align-items: flex-end; }
  .field { display: flex; flex-direction: column; gap: 4px; min-width: 170px; flex: 1; }
  .field label { font-size: 12px; color: #666; font-weight: 600; }
  input, select { font: inherit; padding: 8px 10px; border: 1px solid #cfd3de; border-radius: 4px; background: #fff; }
  input:focus, select:focus { outline: 2px solid #bcd3fb; border-color: #3b82f6; }
  td input, td select { width: 100%; padding: 6px 8px; }
  .notice { background: #fff6e0; border: 1px solid #f3d99a; border-radius: 6px; padding: 12px 16px; margin-bottom: 20px; color: #7a5a10; }
  .error { background: #fdecea; border: 1px solid #f3b9b4; border-radius: 6px; padding: 12px 16px; margin-bottom: 20px; color: #a12a22; }
  .linetotal { text-align: right; padding: 12px 18px; font-size: 16px; font-weight: 600; border-top: 1px solid #e3e5ec; background: #fafbfd; }

  /* summary cards */
  .summary { display: flex; gap: 16px; margin-bottom: 24px; flex-wrap: wrap; }
  .card { flex: 1; min-width: 150px; background: #fff; border: 1px solid #e3e5ec; border-radius: 6px; padding: 16px 18px; text-decoration: none; color: inherit; display: block; }
  a.card:hover { border-color: #3b82f6; box-shadow: 0 2px 8px rgba(59,130,246,.15); text-decoration: none; }
  .card .label { font-size: 11px; letter-spacing: .5px; text-transform: uppercase; color: #888; }
  .card .num { font-size: 24px; font-weight: 600; margin-top: 6px; }
  .card.paid .num { color: #1f9d55; }
  .card.unpaid .num { color: #e0483e; }
  .card.money .num { color: #e0483e; }
  .card.money { border-left: 4px solid #e0483e; }
  .card.paid { border-left: 4px solid #1f9d55; }
  .card.unpaid { border-left: 4px solid #f59e0b; }
  .card.blue { border-left: 4px solid #3b82f6; }

  /* tables in panels */
  .panel { background: #fff; border: 1px solid #e3e5ec; border-radius: 6px; margin-bottom: 24px; overflow: hidden; }
  .panel h2 { margin: 0; padding: 14px 18px; font-size: 15px; font-weight: 600; border-bottom: 1px solid #e3e5ec; }
  .panel .empty { padding: 18px; color: #888; }
  table { width: 100%; border-collapse: collapse; }
  thead th { background: #fafbfd; color: #777; font-size: 11px; letter-spacing: .5px; text-transform: uppercase; font-weight: 600; text-align: left; padding: 10px 18px; border-bottom: 1px solid #e3e5ec; }
  td { padding: 12px 18px; border-bottom: 1px solid #eef0f5; vertical-align: top; }
  tbody tr:hover { background: #f7f9fe; }
  tbody tr:last-child td { border-bottom: none; }
  .r { text-align: right; }
  th.r { text-align: right; }
  a { color: #2b6fd6; text-decoration: none; }
  a:hover { text-decoration: underline; }
  .muted { color: #999; }
  tfoot td { background: #fafbfd; font-weight: 600; border-top: 1px solid #e3e5ec; }
  tfoot td.r { color: #e0483e; }
  dl.facts { display: grid; grid-template-columns: 150px 1fr; gap: 8px 16px; margin: 0; padding: 18px; }
  dl.facts dt { color: #888; font-size: 12px; text-transform: uppercase; letter-spacing: .5px; padding-top: 2px; }
  dl.facts dd { margin: 0; }

  /* status labels */
  .status { font-size: 11px; font-weight: 600; letter-spacing: .4px; }
  .status.paid, .status.invoiced { color: #1f9d55; }
  .status.unpaid { color: #e0483e; }
  .status.open { color: #3b82f6; }

  tr:target { background: #fff6cc !important; box-shadow: inset 3px 0 0 #f59e0b; }
  html { scroll-behavior: smooth; }

  @media (max-width: 800px) { .sidebar { display: none; } .main { margin-left: 0; } .summary { flex-direction: column; } }
  @media print {
    .sidebar, .topbar, .noprint { display: none !important; }
    .main { margin-left: 0; }
    body { background: #fff; }
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
`;

const custName = (data, id) => (findCustomer(data, id) || { name: '(unknown)' }).name;
const custLink = (data, S, id) => {
  const c = findCustomer(data, id);
  if (!c) return '(unknown)';
  return S.live ? `<a href="${urls(S).customer(c.id)}">${esc(c.name)}</a>` : esc(c.name);
};

function layout(data, S, { title, active, topRight, body }) {
  const u = urls(S);
  const paidN = data.invoices.filter(i => isPaid(data, i)).length;
  const unpaidN = data.invoices.length - paidN;
  const nav = (key, href, label, count, cls = '') =>
    `<li><a class="${cls}${active === key ? ' active' : ''}" href="${href}">${label}${count === undefined ? '' : ` <span class="count">${count}</span>`}</a></li>`;
  const menu = S.live
    ? [
        nav('customers', '/customers', 'Customers', data.customers.length),
        nav('items', '/items', 'Items', data.items.length),
        nav('salesOrders', '/sales-orders', 'Sales orders', data.salesOrders.length),
        nav('invoices', '/invoices', 'Invoices', data.invoices.length),
        nav('paid', u.paidSec, 'Paid', paidN, 'sub'),
        nav('unpaid', u.unpaidSec, 'Unpaid', unpaidN, 'sub'),
        nav('payments', '/payments', 'Payments received', data.payments.length),
      ]
    : [
        nav('invoices', u.invoices, 'Invoices', data.invoices.length),
        nav('paid', u.paidSec, 'Paid', paidN, 'sub'),
        nav('unpaid', u.unpaidSec, 'Unpaid', unpaidN, 'sub'),
        nav('payments', u.payments, 'Payments received', data.payments.length),
      ];
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>${css}</style>
</head>
<body>
<nav class="sidebar">
  <div class="brand"><span>&#10003;</span>Paid Check</div>
  <ul class="menu">
    ${menu.join('\n    ')}
  </ul>
</nav>
<div class="main">
  <div class="topbar">
    <div class="search">${esc(title)}</div>
    <div class="org">${topRight || ''}</div>
  </div>
  <div class="content">
${body}
  </div>
</div>
</body>
</html>
`;
}

const btn = (href, label, primary) => `<a class="btn${primary ? ' primary' : ''}" href="${href}">${label}</a>`;

// ---------- invoices list (also report.html) ----------
function invoicesPage(data, S) {
  const u = urls(S);
  const paid = data.invoices.filter(i => isPaid(data, i));
  const unpaid = data.invoices.filter(i => !isPaid(data, i));
  const total = unpaid.reduce((s, i) => s + i.amount, 0);
  const paidTotal = paid.reduce((s, i) => s + i.amount, 0);

  const numCell = i => (S.live ? `<a href="${u.invoice(i.number)}">${esc(i.number)}</a>` : esc(i.number));
  const paidRows = paid.map(i => {
    const links = invoicePayments(data, i)
      .map(p => `<a href="${u.payment(p.id)}">${esc(p.date)} &middot; ${money(p.amount)}</a>`).join('<br>');
    return `<tr id="inv-${slug(i.number)}"><td>${esc(i.date)}</td><td>${numCell(i)}</td><td>${custLink(data, S, i.customerId)}</td><td><span class="status paid">PAID</span></td><td>${links}</td><td class="r">${money(i.amount)}</td><td class="r">0.00</td></tr>`;
  }).join('\n');
  const unpaidRows = unpaid.map(i =>
    `<tr id="inv-${slug(i.number)}"><td>${esc(i.date)}</td><td>${numCell(i)}</td><td>${custLink(data, S, i.customerId)}</td><td><span class="status unpaid">UNPAID</span></td><td class="r">${money(i.amount)}</td><td class="r">${money(i.amount)}</td></tr>`
  ).join('\n');

  const body = `
    <div class="pagehead">
      <div><h1>All Invoices</h1>
      <p class="hint">${S.live ? 'Click an invoice to open it, or a payment to see it in the Payments page.' : 'Snapshot of your invoices. Run the app to create and change them.'}</p></div>
      ${S.live ? `<div class="actions noprint">${btn('/invoices/new', '+ New invoice', true)}</div>` : ''}
    </div>

    <div class="summary">
      <a class="card paid" href="#paid-section"><div class="label">Paid invoices</div><div class="num">${paid.length}</div></a>
      <a class="card unpaid" href="#unpaid-section"><div class="label">Unpaid invoices</div><div class="num">${unpaid.length}</div></a>
      <a class="card money" href="#unpaid-section"><div class="label">Total outstanding</div><div class="num">${money(total)}</div></a>
    </div>

    <div class="panel" id="paid-section">
      <h2>Paid invoices</h2>
      ${paid.length ? `<table>
        <thead><tr><th>Date</th><th>Invoice#</th><th>Customer</th><th>Status</th><th>Payment</th><th class="r">Amount</th><th class="r">Balance due</th></tr></thead>
        <tbody>
${paidRows}
        </tbody>
        <tfoot><tr><td colspan="5">Total paid</td><td class="r" style="color:#1f9d55">${money(paidTotal)}</td><td class="r" style="color:#333">0.00</td></tr></tfoot>
      </table>` : '<div class="empty">No paid invoices yet.</div>'}
    </div>

    <div class="panel" id="unpaid-section">
      <h2>Unpaid invoices</h2>
      ${unpaid.length ? `<table>
        <thead><tr><th>Date</th><th>Invoice#</th><th>Customer</th><th>Status</th><th class="r">Amount</th><th class="r">Balance due</th></tr></thead>
        <tbody>
${unpaidRows}
        </tbody>
        <tfoot><tr><td colspan="5">Total still to collect</td><td class="r">${money(total)}</td></tr></tfoot>
      </table>` : '<div class="empty">Nothing outstanding.</div>'}
    </div>`;
  return layout(data, S, { title: 'Invoices', active: 'invoices', topRight: `${data.invoices.length} invoices`, body });
}

// ---------- payments list (also payments.html) ----------
function paymentsPage(data, S) {
  const u = urls(S);
  const received = data.payments.reduce((s, p) => s + p.amount, 0);
  const known = new Set(data.invoices.map(i => norm(i.number)));
  const rows = data.payments.map(p => {
    const inv = known.has(norm(p.invoice))
      ? `<a href="${u.invoice(p.invoice)}">${esc(p.invoice)}</a>`
      : `${esc(p.invoice)} <span class="muted">(not in invoices)</span>`;
    return `<tr id="${esc(p.id)}"><td>${esc(p.date)}</td><td>${inv}</td><td>${custLink(data, S, p.customerId)}</td><td class="r">${money(p.amount)}</td></tr>`;
  }).join('\n');
  const body = `
    <h1>Payments Received</h1>
    <p class="hint">Click an invoice number to open it. Payments are recorded from the invoice page.</p>
    <div class="summary">
      <div class="card blue"><div class="label">Payments</div><div class="num">${data.payments.length}</div></div>
      <div class="card paid"><div class="label">Total received</div><div class="num">${money(received)}</div></div>
    </div>
    <div class="panel" id="payments-section">
      <h2>Payments received</h2>
      ${data.payments.length ? `<table>
        <thead><tr><th>Date</th><th>Invoice#</th><th>Customer</th><th class="r">Amount</th></tr></thead>
        <tbody>
${rows}
        </tbody>
        <tfoot><tr><td colspan="3">Total received</td><td class="r" style="color:#1f9d55">${money(received)}</td></tr></tfoot>
      </table>` : '<div class="empty">No payments yet.</div>'}
    </div>`;
  return layout(data, S, { title: 'Payments received', active: 'payments', topRight: `${data.payments.length} payments`, body });
}

// ---------- shared pieces for sales orders / invoices ----------
function linesTable(doc) {
  if (!doc.lines.length) {
    return `<div class="empty">This invoice was imported without item lines. Amount: ${money(doc.amount)}</div>`;
  }
  const rows = doc.lines.map(l =>
    `<tr><td>${esc(l.name)}</td><td class="r">${qtyFmt(l.qty)}${l.unit ? ' ' + esc(l.unit) : ''}</td><td class="r">${money(l.rate)}</td><td class="r">${money(l.amount)}</td></tr>`
  ).join('\n');
  return `<table>
    <thead><tr><th>Item</th><th class="r">Quantity</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead>
    <tbody>
${rows}
    </tbody>
    <tfoot><tr><td colspan="3">Total</td><td class="r" style="color:#333">${money(doc.amount)}</td></tr></tfoot>
  </table>`;
}

function docForm(data, kind, preCustomer) {
  const isInv = kind === 'invoice';
  const S = { live: true };
  const title = isInv ? 'New invoice' : 'New sales order';
  const action = isInv ? '/invoices' : '/sales-orders';
  const itemsJson = JSON.stringify(data.items.map(i => ({ id: i.id, name: i.name, rate: i.rate })))
    .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
  const customerOptions = ['<option value="">Select a customer…</option>']
    .concat(data.customers.map(c => `<option value="${esc(c.id)}"${c.id === preCustomer ? ' selected' : ''}>${esc(c.name)}</option>`)).join('');

  const missing = [];
  if (!data.customers.length) missing.push(`no customers yet (<a href="/customers">create one</a>)`);
  if (!data.items.length) missing.push(`no items yet (<a href="/items">create one</a>)`);

  const body = `
    <div class="crumb"><a href="${isInv ? '/invoices' : '/sales-orders'}">&larr; ${isInv ? 'Invoices' : 'Sales orders'}</a></div>
    <h1>${title}</h1>
    <p class="hint">${isInv ? 'Create an invoice directly, without a sales order.' : 'Create a sales order. You can convert it to an invoice later.'}</p>
    ${missing.length ? `<div class="notice">You have ${missing.join(' and ')}.</div>` : ''}
    <form method="post" action="${action}" class="panel">
      <div class="form">
        <div class="row">
          <div class="field"><label for="customerId">Customer</label><select id="customerId" name="customerId" required>${customerOptions}</select></div>
          <div class="field"><label for="date">Date</label><input id="date" type="date" name="date" value="${today()}" required></div>
        </div>
      </div>
      <table id="lines">
        <thead><tr><th>Item</th><th class="r" style="width:110px">Quantity</th><th class="r" style="width:130px">Rate</th><th class="r" style="width:130px">Amount</th><th style="width:60px"></th></tr></thead>
        <tbody></tbody>
      </table>
      <div class="form"><button type="button" class="btn small" id="addLine">+ Add line</button></div>
      <div class="linetotal">Total: <span id="total">0.00</span></div>
      <div class="form"><button type="submit" class="btn primary">${isInv ? 'Create invoice' : 'Create sales order'}</button>
      <a class="btn" href="${isInv ? '/invoices' : '/sales-orders'}">Cancel</a></div>
    </form>
<script>
(function () {
  var ITEMS = ${itemsJson};
  var tbody = document.querySelector('#lines tbody');
  function fmt(n) { return (Math.round(n * 100) / 100).toFixed(2); }
  function recalc() {
    var total = 0;
    Array.prototype.forEach.call(tbody.rows, function (r) {
      var q = parseFloat(r.querySelector('[name=qty]').value) || 0;
      var p = parseFloat(r.querySelector('[name=rate]').value) || 0;
      var a = Math.round(q * p * 100) / 100;
      r.querySelector('.amt').textContent = fmt(a);
      total += a;
    });
    document.getElementById('total').textContent = fmt(total);
  }
  function cell(tr, el, cls) { var td = document.createElement('td'); if (cls) td.className = cls; td.appendChild(el); tr.appendChild(td); return td; }
  function addLine() {
    var tr = document.createElement('tr');
    var sel = document.createElement('select'); sel.name = 'item';
    var first = document.createElement('option'); first.value = ''; first.textContent = 'Select an item…'; sel.appendChild(first);
    ITEMS.forEach(function (i) { var o = document.createElement('option'); o.value = i.id; o.textContent = i.name; sel.appendChild(o); });
    var qty = document.createElement('input'); qty.type = 'number'; qty.name = 'qty'; qty.value = '1'; qty.min = '0'; qty.step = 'any';
    var rate = document.createElement('input'); rate.type = 'number'; rate.name = 'rate'; rate.value = '0.00'; rate.min = '0'; rate.step = 'any';
    var amt = document.createElement('span'); amt.className = 'amt'; amt.textContent = '0.00';
    var del = document.createElement('button'); del.type = 'button'; del.className = 'btn small'; del.textContent = '\\u2715';
    cell(tr, sel); cell(tr, qty, 'r'); cell(tr, rate, 'r'); cell(tr, amt, 'r'); cell(tr, del);
    sel.addEventListener('change', function () {
      var item = ITEMS.filter(function (i) { return i.id === sel.value; })[0];
      if (item) rate.value = Number(item.rate).toFixed(2);
      recalc();
    });
    qty.addEventListener('input', recalc);
    rate.addEventListener('input', recalc);
    del.addEventListener('click', function () { tr.remove(); recalc(); });
    tbody.appendChild(tr);
  }
  document.getElementById('addLine').addEventListener('click', addLine);
  addLine();
})();
</script>`;
  return layout(data, S, { title, active: isInv ? 'invoices' : 'salesOrders', topRight: '', body });
}

// ---------- invoice detail ----------
function invoiceDetail(data, inv, flash) {
  const S = { live: true };
  const paid = isPaid(data, inv);
  const pays = invoicePayments(data, inv);
  const payRows = pays.map(p => `<tr id="${esc(p.id)}"><td>${esc(p.date)}</td><td class="r">${money(p.amount)}</td></tr>`).join('\n');
  const body = `
    <div class="crumb"><a href="/invoices">&larr; Invoices</a></div>
    <div class="pagehead">
      <div><h1>Invoice ${esc(inv.number)} <span class="status ${paid ? 'paid' : 'unpaid'}">${paid ? 'PAID' : 'UNPAID'}</span></h1>
      <p class="hint">Created ${esc(inv.date)}</p></div>
      <div class="actions noprint"><button class="btn" onclick="window.print()">Print</button></div>
    </div>
    ${flash ? `<div class="notice">${esc(flash)}</div>` : ''}
    <div class="panel">
      <dl class="facts">
        <dt>Customer</dt><dd>${custLink(data, S, inv.customerId)}</dd>
        <dt>Date</dt><dd>${esc(inv.date)}</dd>
        <dt>Sales order</dt><dd>${inv.salesOrder ? `<a href="/sales-orders/${enc(inv.salesOrder)}">${esc(inv.salesOrder)}</a>` : '<span class="muted">None (created directly)</span>'}</dd>
        <dt>Balance due</dt><dd><b>${money(paid ? 0 : inv.amount)}</b></dd>
      </dl>
    </div>
    <div class="panel"><h2>Items</h2>${linesTable(inv)}</div>
    <div class="panel"><h2>Payments</h2>
      ${pays.length ? `<table><thead><tr><th>Date</th><th class="r">Amount</th></tr></thead><tbody>
${payRows}
      </tbody></table>` : '<div class="empty">No payment recorded yet.</div>'}
      ${paid ? '' : `<form method="post" action="/invoices/${enc(inv.number)}/payment" class="form noprint" style="border-top:1px solid #e3e5ec">
        <div class="row" style="margin-bottom:0">
          <div class="field"><label for="pdate">Payment date</label><input id="pdate" type="date" name="date" value="${today()}" required></div>
          <div><button class="btn primary" type="submit">Record payment of ${money(inv.amount)}</button></div>
        </div>
      </form>`}
    </div>`;
  return layout(data, S, { title: `Invoice ${inv.number}`, active: 'invoices', topRight: '', body });
}

// ---------- sales orders ----------
function salesOrdersPage(data) {
  const S = { live: true };
  const rows = data.salesOrders.slice().reverse().map(s => {
    const inv = s.invoice ? `<a href="/invoices/${enc(s.invoice)}">${esc(s.invoice)}</a>` : '<span class="muted">&mdash;</span>';
    return `<tr><td>${esc(s.date)}</td><td><a href="/sales-orders/${enc(s.number)}">${esc(s.number)}</a></td><td>${custLink(data, S, s.customerId)}</td><td><span class="status ${s.status}">${s.status === 'invoiced' ? 'INVOICED' : 'OPEN'}</span></td><td>${inv}</td><td class="r">${money(s.amount)}</td></tr>`;
  }).join('\n');
  const open = data.salesOrders.filter(s => s.status === 'open');
  const body = `
    <div class="pagehead">
      <div><h1>Sales Orders</h1><p class="hint">Create a sales order from your items, then convert it to an invoice.</p></div>
      <div class="actions noprint">${btn('/sales-orders/new', '+ New sales order', true)}</div>
    </div>
    <div class="summary">
      <div class="card blue"><div class="label">Open sales orders</div><div class="num">${open.length}</div></div>
      <div class="card paid"><div class="label">Invoiced</div><div class="num">${data.salesOrders.length - open.length}</div></div>
    </div>
    <div class="panel"><h2>All sales orders</h2>
      ${data.salesOrders.length ? `<table>
        <thead><tr><th>Date</th><th>Sales order#</th><th>Customer</th><th>Status</th><th>Invoice</th><th class="r">Amount</th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>` : '<div class="empty">No sales orders yet. Click "+ New sales order" to create one.</div>'}
    </div>`;
  return layout(data, S, { title: 'Sales orders', active: 'salesOrders', topRight: `${data.salesOrders.length} sales orders`, body });
}

function salesOrderDetail(data, so, flash) {
  const S = { live: true };
  const isOpen = so.status === 'open';
  const body = `
    <div class="crumb"><a href="/sales-orders">&larr; Sales orders</a></div>
    <div class="pagehead">
      <div><h1>Sales order ${esc(so.number)} <span class="status ${so.status}">${isOpen ? 'OPEN' : 'INVOICED'}</span></h1>
      <p class="hint">Created ${esc(so.date)}</p></div>
      <div class="actions noprint">
        <button class="btn" onclick="window.print()">Print</button>
        ${isOpen ? `<form method="post" action="/sales-orders/${enc(so.number)}/convert" onsubmit="return confirm('Convert ${esc(so.number)} to an invoice?')" style="margin:0"><button class="btn primary" type="submit">Convert to invoice</button></form>` : ''}
      </div>
    </div>
    ${flash ? `<div class="notice">${esc(flash)}</div>` : ''}
    <div class="panel">
      <dl class="facts">
        <dt>Customer</dt><dd>${custLink(data, S, so.customerId)}</dd>
        <dt>Date</dt><dd>${esc(so.date)}</dd>
        <dt>Invoice</dt><dd>${so.invoice ? `<a href="/invoices/${enc(so.invoice)}">${esc(so.invoice)}</a>` : '<span class="muted">Not invoiced yet</span>'}</dd>
      </dl>
    </div>
    <div class="panel"><h2>Items</h2>${linesTable(so)}</div>`;
  return layout(data, S, { title: `Sales order ${so.number}`, active: 'salesOrders', topRight: '', body });
}

// ---------- items ----------
function itemsPage(data) {
  const S = { live: true };
  const rows = data.items.map(i =>
    `<tr><td>${esc(i.name)}</td><td>${esc(i.description || '')}</td><td>${esc(i.unit || '')}</td><td class="r">${money(i.rate)}</td></tr>`
  ).join('\n');
  const body = `
    <h1>Items</h1>
    <p class="hint">The products or services you sell. Pick them when you create a sales order or an invoice.</p>
    <form method="post" action="/items" class="panel">
      <h2>New item</h2>
      <div class="form">
        <div class="row">
          <div class="field" style="flex:2"><label for="name">Name</label><input id="name" name="name" required maxlength="100"></div>
          <div class="field"><label for="unit">Unit (optional)</label><input id="unit" name="unit" maxlength="20" placeholder="pcs, hour, box"></div>
          <div class="field"><label for="rate">Rate</label><input id="rate" name="rate" type="number" min="0" step="any" value="0.00" required></div>
        </div>
        <div class="row">
          <div class="field"><label for="description">Description (optional)</label><input id="description" name="description" maxlength="200"></div>
        </div>
        <button class="btn primary" type="submit">Add item</button>
      </div>
    </form>
    <div class="panel"><h2>All items</h2>
      ${data.items.length ? `<table>
        <thead><tr><th>Name</th><th>Description</th><th>Unit</th><th class="r">Rate</th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>` : '<div class="empty">No items yet. Add your first item above.</div>'}
    </div>`;
  return layout(data, S, { title: 'Items', active: 'items', topRight: `${data.items.length} items`, body });
}

// ---------- customers ----------
function customersPage(data) {
  const S = { live: true };
  const rows = data.customers.map(c => {
    const st = customerStats(data, c.id);
    return `<tr><td><a href="/customers/${enc(c.id)}">${esc(c.name)}</a></td><td>${esc(c.email || '')}</td><td class="r">${st.salesOrders.length}</td><td class="r">${st.invoices.length}</td><td class="r" style="color:${st.outstanding > 0 ? '#e0483e' : '#333'}">${money(st.outstanding)}</td></tr>`;
  }).join('\n');
  const body = `
    <h1>Customers</h1>
    <p class="hint">Open a customer to see their sales orders, invoices and payments.</p>
    <form method="post" action="/customers" class="panel">
      <h2>New customer</h2>
      <div class="form">
        <div class="row">
          <div class="field" style="flex:2"><label for="name">Name</label><input id="name" name="name" required maxlength="120"></div>
          <div class="field" style="flex:2"><label for="email">Email (optional)</label><input id="email" name="email" type="email" maxlength="120"></div>
        </div>
        <button class="btn primary" type="submit">Add customer</button>
      </div>
    </form>
    <div class="panel"><h2>All customers</h2>
      ${data.customers.length ? `<table>
        <thead><tr><th>Customer</th><th>Email</th><th class="r">Sales orders</th><th class="r">Invoices</th><th class="r">Outstanding</th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>` : '<div class="empty">No customers yet.</div>'}
    </div>`;
  return layout(data, S, { title: 'Customers', active: 'customers', topRight: `${data.customers.length} customers`, body });
}

function customerDetail(data, c) {
  const S = { live: true };
  const st = customerStats(data, c.id);
  const soRows = st.salesOrders.slice().reverse().map(s =>
    `<tr><td>${esc(s.date)}</td><td><a href="/sales-orders/${enc(s.number)}">${esc(s.number)}</a></td><td><span class="status ${s.status}">${s.status === 'invoiced' ? 'INVOICED' : 'OPEN'}</span></td><td>${s.invoice ? `<a href="/invoices/${enc(s.invoice)}">${esc(s.invoice)}</a>` : '<span class="muted">&mdash;</span>'}</td><td class="r">${money(s.amount)}</td></tr>`
  ).join('\n');
  const invRows = st.invoices.map(i => {
    const paid = isPaid(data, i);
    return `<tr><td>${esc(i.date)}</td><td><a href="/invoices/${enc(i.number)}">${esc(i.number)}</a></td><td><span class="status ${paid ? 'paid' : 'unpaid'}">${paid ? 'PAID' : 'UNPAID'}</span></td><td class="r">${money(i.amount)}</td><td class="r">${money(paid ? 0 : i.amount)}</td></tr>`;
  }).join('\n');
  const payRows = st.payments.map(p =>
    `<tr><td>${esc(p.date)}</td><td><a href="/invoices/${enc(p.invoice)}">${esc(p.invoice)}</a></td><td class="r">${money(p.amount)}</td></tr>`
  ).join('\n');
  const body = `
    <div class="crumb"><a href="/customers">&larr; Customers</a></div>
    <div class="pagehead">
      <div><h1>${esc(c.name)}</h1><p class="hint">${c.email ? esc(c.email) : 'No email saved'}</p></div>
      <div class="actions noprint">
        ${btn(`/sales-orders/new?customer=${enc(c.id)}`, '+ New sales order')}
        ${btn(`/invoices/new?customer=${enc(c.id)}`, '+ New invoice', true)}
      </div>
    </div>
    <div class="summary">
      <div class="card blue"><div class="label">Sales orders</div><div class="num">${st.salesOrders.length}</div></div>
      <div class="card unpaid"><div class="label">Invoices</div><div class="num">${st.invoices.length}</div></div>
      <div class="card paid"><div class="label">Payments received</div><div class="num">${money(st.received)}</div></div>
      <div class="card money"><div class="label">Outstanding</div><div class="num">${money(st.outstanding)}</div></div>
    </div>
    <div class="panel"><h2>Sales orders</h2>
      ${st.salesOrders.length ? `<table><thead><tr><th>Date</th><th>Sales order#</th><th>Status</th><th>Invoice</th><th class="r">Amount</th></tr></thead><tbody>
${soRows}
      </tbody></table>` : '<div class="empty">No sales orders for this customer.</div>'}
    </div>
    <div class="panel"><h2>Invoices</h2>
      ${st.invoices.length ? `<table><thead><tr><th>Date</th><th>Invoice#</th><th>Status</th><th class="r">Amount</th><th class="r">Balance due</th></tr></thead><tbody>
${invRows}
      </tbody></table>` : '<div class="empty">No invoices for this customer.</div>'}
    </div>
    <div class="panel"><h2>Payments</h2>
      ${st.payments.length ? `<table><thead><tr><th>Date</th><th>Invoice#</th><th class="r">Amount</th></tr></thead><tbody>
${payRows}
      </tbody></table>` : '<div class="empty">No payments from this customer yet.</div>'}
    </div>`;
  return layout(data, S, { title: c.name, active: 'customers', topRight: '', body });
}

function errorPage(data, message, status) {
  const S = { live: true };
  const body = `
    <h1>${status === 404 ? 'Not found' : 'Something is not right'}</h1>
    <div class="error">${esc(message)}</div>
    <a class="btn" href="javascript:history.back()">&larr; Go back</a> ${btn('/invoices', 'Invoices')}`;
  return layout(data, S, { title: status === 404 ? 'Not found' : 'Error', active: '', topRight: '', body });
}

module.exports = {
  invoicesPage, paymentsPage, docForm, invoiceDetail, salesOrdersPage, salesOrderDetail,
  itemsPage, customersPage, customerDetail, errorPage,
};
