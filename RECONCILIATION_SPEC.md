# Pampesa reconciliation specification

Authoritative formulas: `@pampesa/reconciliation`.

Official stored totals: `public.reconcile_shift` (migration `20261121170000_phase4_reconciliation.sql`). The function reads meter readings and the till ledger. It does not accept a client-supplied total.

## Fuel dispensing (per nozzle segment)

`litres = closing_reading − opening_reading` (with audited reset/replacement events).

## Fuel sales

`sales = litres × applicable_selling_price` per segment. Price changes require boundary readings; missing boundaries **flag** the shift—no silent closing-price fallback.

## M-Pesa fuel collections

`fuel_mpesa = CB − OB + W + F − I − D − A`

- **OB/CB:** opening/closing till balance  
- **W:** withdrawals/banking (out)  
- **F:** fees (out)  
- **I/D/A:** non-fuel incoming amounts (subtracted)

Implemented: `calculateGrossMpesaFuelCollections()` in `packages/reconciliation`.

## Expected cash

`expected_cash = total_fuel_sales − m_pesa_fuel − credit_sales − other_non_cash`

`cash_variance = actual_cash_count − expected_cash`

## Tank inventory

`expected_closing = opening + deliveries + transfers_in − transfers_out − nozzle_dispensing ± adjustments`

Credit volume is inside nozzle dispensing—**never** deduct twice.

## Required automated tests (checklist)

Phase 4 implements all items; Phase 0 smoke tests cover §48 and §49.

1. One attendant, one nozzle  
2. One attendant, two nozzles  
3. One attendant, four nozzles  
4. Two attendants, four nozzles  
5. Two attendants, different nozzles  
6–10. Handovers and overlaps  
11–14. Credit scenarios  
15–22. Till / M-Pesa movements  
23–24. Price change / missing boundary  
25–28. Tank scenarios  
29–33. Cash/M-Pesa variances  
34–37. Shift lifecycle  
38. Offline duplicate  
39–40. Tenant and permission enforcement (integration)