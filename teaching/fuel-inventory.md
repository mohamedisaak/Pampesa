# Fuel inventory

Sales through nozzles reduce tank stock once when a shift is **locked**. Credit sales are a **payment type**, not extra litres—the same dispensing already reduced the tank.

## Deliveries and adjustments

1. Station → **Inventory & deliveries**.
2. **Receive delivery** — litres post to the tank ledger and `current_stock` immediately.
3. **Transfer** — move stock between two tanks of the same product at one station.
4. **Adjustment** — authorised dip variance or correction (signed litres).

## Shift tank check

When closing a shift, optional **opening/closing dip** readings per tank feed into **Calculate shift**:

`expected closing = opening dip + movements since shift start − nozzle litres`

Variance = physical closing dip − expected closing. Deliveries recorded during the shift count in movements automatically.