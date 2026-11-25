# How Pampesa is structured

Pampesa is a **monorepo**: multiple apps and libraries in one git repository.

- **Apps** are what users run (web in the browser, mobile on a phone).
- **Packages** are shared code—especially reconciliation math that must match everywhere.

The **backend** is Supabase: Postgres holds data; Row Level Security enforces who can see which rows; Auth handles login.

Read [ARCHITECTURE.md](../ARCHITECTURE.md) next.