# BRIEF

## Goal
See which invoices are paid, which are not, and how much money is still to collect.

## Input
- invoices.csv: number, client, date, amount
- payments.csv: date, invoice, client, amount

## Output
- On screen: how many are paid, how many are not, the list of unpaid invoices, and the total still to collect.
- report.html: the same, easy to read and print.

## Rule
An invoice is paid when its number appears in the invoice column of payments.csv.

## Done when
With the practice files: 8 paid, 2 not paid (INV-1007 and INV-1010), 1295.00 still to collect.
