# Reconciliation

Station owners need to trust:

- Litres dispensed per nozzle
- Cash and M-Pesa per attendant
- Tank levels

The formulas live in `packages/reconciliation`. Tests there use the worked examples from the specification (one nozzle, handovers, credit, M-Pesa withdrawals, price changes, and the combined two-attendant shift).

The web app does not invent the official totals. It saves meter readings, till movements, credit, and the cash count. `reconcile_shift` reads those rows and stores the result. The screen then shows:

- Fuel sold
- M-Pesa collected
- Credit given
- Cash expected
- Cash counted
- Shortage, surplus, or shift balanced

A price change during a shift needs the meter reading at the change. Without that reading the shift is flagged and is not priced at the closing price.

Locking an approved shift subtracts the dispensed litres from the tank once. Reopening the shift puts those litres back.

See [RECONCILIATION_SPEC.md](../RECONCILIATION_SPEC.md).
