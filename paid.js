// Paid Check: shows which invoices are paid, and lets you manage customers, items,
// sales orders, invoices and payments in your browser.
//
//   node paid.js          prints the summary, writes report.html + payments.html, starts the app
//   node paid.js --once   only prints the summary and writes the two html files
//
// Data is saved in data.json. The first time, it is filled from invoices.csv and payments.csv.
const fs = require('fs');
const path = require('path');
const store = require('./lib/store');
const views = require('./lib/views');
const { createServer } = require('./lib/server');

const dataFile = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const outDir = process.env.OUT_DIR || __dirname;
const port = parseInt(process.env.PORT, 10) || 3000;

const db = store.open(dataFile, __dirname);
const data = db.data;

// On screen
const money = n => n.toFixed(2);
const paid = data.invoices.filter(i => store.isPaid(data, i));
const unpaid = data.invoices.filter(i => !store.isPaid(data, i));
const total = unpaid.reduce((sum, i) => sum + i.amount, 0);

console.log(`Paid:     ${paid.length}`);
console.log(`Not paid: ${unpaid.length}`);
console.log('\nUnpaid invoices:');
unpaid.forEach(i => {
  const c = store.findCustomer(data, i.customerId);
  console.log(`  ${i.number}  ${c ? c.name : ''}  ${i.date}  ${money(i.amount)}`);
});
console.log(`\nTotal still to collect: ${money(total)}`);

// Printable snapshot files (same look, no buttons)
const snapshot = { live: false };
fs.writeFileSync(path.join(outDir, 'report.html'), views.invoicesPage(data, snapshot));
fs.writeFileSync(path.join(outDir, 'payments.html'), views.paymentsPage(data, snapshot));
console.log('\nSaved report.html and payments.html');

if (!process.argv.includes('--once')) {
  const server = createServer(db);
  server.on('error', e => {
    console.error(e.code === 'EADDRINUSE'
      ? `\nPort ${port} is already in use. Is the app already running? Try PORT=3001 node paid.js`
      : e.message);
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`\nApp is running: http://localhost:${port}   (press Ctrl+C to stop)`);
  });
}
