# GitHub setup

The monorepo is ready for an initial push. Secrets (`.env.local`, etc.) stay out of git via `.gitignore`.

## Push to your existing empty repo

1. Log in (one time): `gh auth login`
2. Add the remote (replace with your repo URL):
   ```bash
   git remote add origin https://github.com/<owner>/<repo>.git
   git push -u origin main
   ```
3. Confirm **Actions** → **CI** is green on `main`.

If `origin` already exists with the wrong URL:

```bash
git remote set-url origin https://github.com/<owner>/<repo>.git
git push -u origin main
```