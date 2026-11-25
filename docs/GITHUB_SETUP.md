# GitHub setup

The monorepo is ready for an initial push. Secrets (`.env.local`, etc.) stay out of git via `.gitignore`.

## Repository

**Remote:** `https://github.com/mohamedisaak/Pampesa.git` (`origin` on `main`).

Confirm **Actions** → **CI** is green after each push.

To push from another machine:

```bash
git remote add origin https://github.com/mohamedisaak/Pampesa.git
git push -u origin main
```