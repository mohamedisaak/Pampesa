# Multi-tenancy

Each petrol station owner is a **customer organisation**. Their data must never mix with another organisation's data.

Every important table row includes `organisation_id`. **Row Level Security** in Postgres enforces access even if someone calls the API directly.