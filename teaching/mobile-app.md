# Mobile app

One React Native app serves attendants, supervisors, and owners. After login, **role-based routing** applies:

| Role | Mobile experience |
|------|-------------------|
| **Attendant** | Native tabs: Home, Pumps, Till, Credit, Close shift |
| **Owner / supervisor / manager** | Native daily ops (approve/reopen shifts, add expenses & deliveries, customers & credit) plus **Web** for accounts and full admin |

Managers need `EXPO_PUBLIC_STATION_WEB_URL` in `apps/mobile/.env` pointing at the running station-web app (use a LAN IP on real devices).

Offline support (SQLite sync) comes in Phase 10.