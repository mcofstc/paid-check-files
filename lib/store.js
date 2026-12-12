'use strict';
// Data layer: loads and saves data.json, seeds it from the CSV files the first time,
// and holds the small rules (what is paid, next numbers, totals).
const fs = require('fs');
const path = require('path');

const norm = s => String(s == null ? '' : s).trim().toUpperCase();
const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

class UserError extends Error {}

function readCsv(file) {
  if (!fs.existsSync(file)) return [];
  const lines = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return [];
  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  return lines.slice(1).map(line => {
    const cells = line.split(',');
    const row = {};
    headers.forEach((h, i) => (row[h] = (cells[i] || '').trim()));
    return row;
  });
}

function emptyData() {
  return { customers: [], items: [], salesOrders: [], invoices: [], payments: [] };
}

function maxSuffix(list, pick, re) {
  let max = 0;
  list.forEach(x => {
    const m = re.exec(pick(x));
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  return max;
}

function findCustomerByName(data, name) {
  return data.customers.find(c => norm(c.name) === norm(name));
}

function addCustomer(data, name, email) {
  name = String(name || '').trim();
  if (!name) throw new UserError('Customer name is required.');
  if (name.length > 120) throw new UserError('Customer name is too long.');
  if (findCustomerByName(data, name)) throw new UserError(`A customer called "${name}" already exists.`);
  const n = maxSuffix(data.customers, c => c.id, /^c(\d+)$/) + 1;
  const customer = { id: `c${n}`, name, email: String(email || '').trim().slice(0, 120) };
  data.customers.push(customer);
  return customer;
}

function seed(dir) {
  const data = emptyData();
  const getCustomer = name => findCustomerByName(data, name) || addCustomer(data, name, '');
  readCsv(path.join(dir, 'invoices.csv')).forEach(r => {
    data.invoices.push({
      number: r.number, customerId: getCustomer(r.client).id, date: r.date,
      amount: round2(parseFloat(r.amount) || 0), lines: [], salesOrder: null,
    });
  });
  readCsv(path.join(dir, 'payments.csv')).forEach((r, idx) => {
    data.payments.push({
      id: `pay-${idx + 1}`, date: r.date, invoice: r.invoice,
      customerId: getCustomer(r.client).id, amount: round2(parseFloat(r.amount) || 0),
    });
  });
  return data;
}

function open(file, seedDir) {
  let data;
  if (fs.existsSync(file)) data = Object.assign(emptyData(), JSON.parse(fs.readFileSync(file, 'utf8')));
  else data = seed(seedDir);
  const save = () => {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, file);
  };
  if (!fs.existsSync(file)) save();
  return { data, save };
}

// ---- rules ----
// An invoice is paid when its number appears in the invoice column of the payments.
const isPaid = (data, inv) => data.payments.some(p => norm(p.invoice) === norm(inv.number));
const invoicePayments = (data, inv) => data.payments.filter(p => norm(p.invoice) === norm(inv.number));
const findCustomer = (data, id) => data.customers.find(c => c.id === id);

function customerStats(data, id) {
  const invoices = data.invoices.filter(i => i.customerId === id);
  const salesOrders = data.salesOrders.filter(s => s.customerId === id);
  const payments = data.payments.filter(p => p.customerId === id);
  const outstanding = round2(invoices.filter(i => !isPaid(data, i)).reduce((s, i) => s + i.amount, 0));
  const received = round2(payments.reduce((s, p) => s + p.amount, 0));
  return { invoices, salesOrders, payments, outstanding, received };
}

// ---- next numbers ----
const nextInvoiceNumber = data => {
  const max = maxSuffix(data.invoices, i => i.number, /^INV-(\d+)$/i);
  return `INV-${max ? max + 1 : 1001}`;
};
const nextSalesOrderNumber = data =>
  `SO-${String(maxSuffix(data.salesOrders, s => s.number, /^SO-(\d+)$/i) + 1).padStart(4, '0')}`;
const nextPaymentId = data => `pay-${maxSuffix(data.payments, p => p.id, /^pay-(\d+)$/) + 1}`;
const nextItemId = data => `i${maxSuffix(data.items, i => i.id, /^i(\d+)$/) + 1}`;

// ---- form helpers ----
function number(v) {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : NaN;
}

function validDate(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !Number.isNaN(Date.parse(v));
}

// Reads the item / qty / rate rows of a sales order or invoice form.
function parseLines(data, params) {
  const ids = params.getAll('item');
  const qtys = params.getAll('qty');
  const rates = params.getAll('rate');
  const lines = [];
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i]) continue;
    const item = data.items.find(x => x.id === ids[i]);
    if (!item) throw new UserError('One of the items no longer exists.');
    const qty = number(qtys[i]);
    const rate = number(rates[i]);
    if (!(qty > 0) || qty > 1e6) throw new UserError(`Quantity for "${item.name}" must be more than 0.`);
    if (!(rate >= 0) || rate > 1e9) throw new UserError(`Rate for "${item.name}" must be 0 or more.`);
    lines.push({ itemId: item.id, name: item.name, unit: item.unit, qty, rate, amount: round2(qty * rate) });
  }
  if (!lines.length) throw new UserError('Add at least one item line.');
  return { lines, total: round2(lines.reduce((s, l) => s + l.amount, 0)) };
}

module.exports = {
  UserError, norm, round2, open, isPaid, invoicePayments, findCustomer, findCustomerByName,
  customerStats, addCustomer, nextInvoiceNumber, nextSalesOrderNumber, nextPaymentId, nextItemId,
  number, validDate, parseLines,
};
