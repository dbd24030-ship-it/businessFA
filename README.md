# ClearLedger — Business Financial Intelligence

A starter repository for a universal business financial intelligence platform.

This first version is intentionally a **prototype**:
- React + TypeScript + Vite frontend
- Cloudflare Worker API
- Cloudflare D1 database schema
- Sample dashboard data (not connected to a real business or bank)

## 1. Requirements

Install:
- Node.js (LTS)
- Git
- VS Code

Create accounts:
- GitHub: https://github.com/
- Cloudflare: https://dash.cloudflare.com/

## 2. Run the app locally

Open this folder in VS Code, then run:

```bash
npm install
npm run dev
```

Open the local URL printed in the terminal (usually http://localhost:5173).

## 3. Create your GitHub repository

1. Sign in to GitHub and click **New repository**.
2. Name it `clearledger`.
3. Choose **Private** while developing because financial software can eventually contain sensitive information.
4. Do not initialise it with a README (this folder already has one).
5. In the VS Code terminal, run:

```bash
git init
git add .
git commit -m "Initial ClearLedger starter"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/clearledger.git
git push -u origin main
```

Replace `YOUR-USERNAME` with your GitHub username.

## 4. Cloudflare setup (when ready)

Install Wrangler:

```bash
npm install
npx wrangler login
```

Create the D1 database:

```bash
npx wrangler d1 create clearledger-db
```

Cloudflare will return a database ID. Copy it into `wrangler.toml` in place of `REPLACE_WITH_YOUR_D1_DATABASE_ID`.

Apply the database schema:

```bash
npx wrangler d1 migrations apply DB --local
```

For the deployed database, use:

```bash
npx wrangler d1 migrations apply DB --remote
```

Build and deploy:

```bash
npm run build
npx wrangler deploy
```

## 5. Important product rules

- Never treat an unpaid invoice as cash in the bank.
- Keep actual cash, expected receivables, restricted funds and committed expenses separate.
- Keep loan principal outstanding separate from future instalments and interest.
- Financial calculations must be performed by tested application logic, not guessed by an AI assistant.
- Use fictional/sample data during development. Do not upload real customer or bank information to this prototype.

## Current status

This is a starting point, not a finished accounting or financial-advice product. Authentication, permissions, production validation, audit logs, backups, and tested financial calculations must be added before real businesses use it.
