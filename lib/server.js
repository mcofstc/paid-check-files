'use strict';
// A tiny web server (Node's built-in http only). Pages are plain links, changes are plain forms.
const http = require('http');
const st = require('./store');
const v = require('./views');

const { UserError } = st;
const today = () => new Date().toLocaleDateString('en-CA');

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 1e6) { reject(new UserError('That request is too big.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(new URLSearchParams(Buffer.concat(chunks).toString('utf8'))));
    req.on('error', reject);
  });
}

function createServer(store) {
  const data = store.data;
  const save = store.save;

  const send = (res, code, html) => {
    res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
  };
  const redirect = (res, to) => { res.writeHead(303, { Location: to }); res.end(); };
  const notFound = (res, what) => send(res, 404, v.errorPage(data, what || 'That page does not exist.', 404));

  const dec = s => { try { return decodeURIComponent(s); } catch (e) { throw new UserError('Bad address.'); } };
  const findInvoice = n => data.invoices.find(i => st.norm(i.number) === st.norm(n));
  const findSO = n => data.salesOrders.find(s => st.norm(s.number) === st.norm(n));

  function readDoc(params) {
    const customer = st.findCustomer(data, params.get('customerId'));
    if (!customer) throw new UserError('Choose a customer.');
    const date = params.get('date');
    if (!st.validDate(date)) throw new UserError('Choose a valid date.');
    const { lines, total } = st.parseLines(data, params);
    return { customerId: customer.id, date, lines, amount: total };
  }

  function makeInvoice(doc, salesOrder) {
    const inv = {
      number: st.nextInvoiceNumber(data), customerId: doc.customerId, date: doc.date,
      amount: doc.amount, lines: doc.lines.map(l => Object.assign({}, l)), salesOrder: salesOrder || null,
    };
    data.invoices.push(inv);
    return inv;
  }

  function get(res, p, url) {
    let m;
    if (p === '/') return redirect(res, '/invoices');
    if (p === '/invoices') return send(res, 200, v.invoicesPage(data, { live: true }));
    if (p === '/invoices/new') return send(res, 200, v.docForm(data, 'invoice', url.searchParams.get('customer')));
    if ((m = /^\/invoices\/([^/]+)$/.exec(p))) {
      const inv = findInvoice(dec(m[1]));
      return inv ? send(res, 200, v.invoiceDetail(data, inv, url.searchParams.get('msg'))) : notFound(res, 'That invoice does not exist.');
    }
    if (p === '/sales-orders') return send(res, 200, v.salesOrdersPage(data));
    if (p === '/sales-orders/new') return send(res, 200, v.docForm(data, 'salesOrder', url.searchParams.get('customer')));
    if ((m = /^\/sales-orders\/([^/]+)$/.exec(p))) {
      const so = findSO(dec(m[1]));
      return so ? send(res, 200, v.salesOrderDetail(data, so, url.searchParams.get('msg'))) : notFound(res, 'That sales order does not exist.');
    }
    if (p === '/items') return send(res, 200, v.itemsPage(data));
    if (p === '/customers') return send(res, 200, v.customersPage(data));
    if ((m = /^\/customers\/([^/]+)$/.exec(p))) {
      const c = st.findCustomer(data, dec(m[1]));
      return c ? send(res, 200, v.customerDetail(data, c)) : notFound(res, 'That customer does not exist.');
    }
    if (p === '/payments') return send(res, 200, v.paymentsPage(data, { live: true }));
    return notFound(res);
  }

  function post(res, p, params) {
    let m;
    if (p === '/customers') {
      const c = st.addCustomer(data, params.get('name'), params.get('email'));
      save();
      return redirect(res, `/customers/${encodeURIComponent(c.id)}`);
    }
    if (p === '/items') {
      const name = String(params.get('name') || '').trim();
      const rate = st.number(params.get('rate'));
      if (!name) throw new UserError('Item name is required.');
      if (name.length > 100) throw new UserError('Item name is too long.');
      if (!(rate >= 0) || rate > 1e9) throw new UserError('Rate must be 0 or more.');
      if (data.items.some(i => st.norm(i.name) === st.norm(name))) throw new UserError(`An item called "${name}" already exists.`);
      data.items.push({
        id: st.nextItemId(data), name, rate: st.round2(rate),
        unit: String(params.get('unit') || '').trim().slice(0, 20),
        description: String(params.get('description') || '').trim().slice(0, 200),
      });
      save();
      return redirect(res, '/items');
    }
    if (p === '/invoices') {
      const inv = makeInvoice(readDoc(params), null);
      save();
      return redirect(res, `/invoices/${encodeURIComponent(inv.number)}`);
    }
    if (p === '/sales-orders') {
      const doc = readDoc(params);
      const so = {
        number: st.nextSalesOrderNumber(data), customerId: doc.customerId, date: doc.date,
        lines: doc.lines, amount: doc.amount, status: 'open', invoice: null,
      };
      data.salesOrders.push(so);
      save();
      return redirect(res, `/sales-orders/${encodeURIComponent(so.number)}`);
    }
    if ((m = /^\/sales-orders\/([^/]+)\/convert$/.exec(p))) {
      const so = findSO(dec(m[1]));
      if (!so) return notFound(res, 'That sales order does not exist.');
      if (so.status !== 'open') throw new UserError(`${so.number} has already been converted to ${so.invoice}.`);
      const inv = makeInvoice({ customerId: so.customerId, date: today(), lines: so.lines, amount: so.amount }, so.number);
      so.status = 'invoiced';
      so.invoice = inv.number;
      save();
      return redirect(res, `/invoices/${encodeURIComponent(inv.number)}?msg=${encodeURIComponent(`Created from sales order ${so.number}.`)}`);
    }
    if ((m = /^\/invoices\/([^/]+)\/payment$/.exec(p))) {
      const inv = findInvoice(dec(m[1]));
      if (!inv) return notFound(res, 'That invoice does not exist.');
      if (st.isPaid(data, inv)) throw new UserError(`${inv.number} is already paid.`);
      const date = params.get('date') || today();
      if (!st.validDate(date)) throw new UserError('Choose a valid payment date.');
      data.payments.push({ id: st.nextPaymentId(data), date, invoice: inv.number, customerId: inv.customerId, amount: inv.amount });
      save();
      return redirect(res, `/invoices/${encodeURIComponent(inv.number)}?msg=${encodeURIComponent('Payment recorded.')}`);
    }
    return notFound(res);
  }

  return http.createServer(async (req, res) => {
    try {
      // Only answer to this computer, under its own name (blocks other sites from posting to it).
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) {
        res.writeHead(403); return res.end('Forbidden');
      }
      const url = new URL(req.url, 'http://localhost');
      const p = url.pathname.replace(/\/+$/, '') || '/';
      if (req.method === 'GET' || req.method === 'HEAD') return get(res, p, url);
      if (req.method === 'POST') {
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) { res.writeHead(403); return res.end('Forbidden'); }
        return post(res, p, await readBody(req));
      }
      res.writeHead(405); res.end('Method not allowed');
    } catch (e) {
      if (e instanceof UserError) return send(res, 400, v.errorPage(data, e.message, 400));
      console.error(e);
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Something went wrong. See the terminal for details.');
    }
  });
}

module.exports = { createServer };
