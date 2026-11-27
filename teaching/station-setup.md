# Station setup (Phase 2)

After you create an **organisation**, you add **stations** under it. Each station has:

1. **Fuel products & prices** — enable Petrol/Diesel and set selling (and optional purchase) prices. Price changes are stored in `fuel_price_history`.
2. **Tanks** — underground storage tied to one fuel product. Each tank has **capacity** and an **opening dip-stick reading** (litres in the tank when you start on Pampesa).
3. **Machines** — pumps with **1, 2, or 4** nozzles (created automatically). You can **delete** a machine from station **Settings** before any shifts use it.
4. **Nozzles** — each must link to a **product** and a **tank** of the same product.
5. **Employees** — org-wide records; assign them to a station when they work there.

Sensitive writes use **RPCs** (`create_station`, `create_tank`, `create_machine`, `configure_nozzle`, etc.) so permissions are checked server-side. Reads use **RLS** so you only see your organisation’s data.

In **station-web**: open an organisation → **Configure** a station or **Add station**.