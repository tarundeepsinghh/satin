# Deploying Satin to AWS Lightsail

Everything runs on one Lightsail instance behind nginx, with Postgres alongside:

| Address | What | How it runs |
| --- | --- | --- |
| `www.satinbysukhmani.com` | Storefront (`apps/web`) | `satin-web` (pm2) on `127.0.0.1:4321` |
| `admin.satinbysukhmani.com` | Admin (`apps/admin`) | Static files in `apps/admin/out`, served by nginx |
| `api.satinbysukhmani.com` | API (`apps/api`) | `satin-api` (pm2) on `127.0.0.1:4100` |
| Postgres 17 | Database | Lightsail managed database (recommended) or on the instance |

Replace `satinbysukhmani.com` everywhere below (and in `deploy/nginx/satin.conf`) if the domain is different.

## 1. Create the server (once)

1. **Lightsail → Create instance**: Linux, **Ubuntu 24.04 LTS**, at least the **2 GB RAM** plan (building Next.js and Astro needs the memory). Same region as the database, e.g. Mumbai (`ap-south-1`).
2. **Networking**: attach a **static IP**; in the IPv4 firewall allow **HTTP 80** and **HTTPS 443** (SSH 22 is already open).
3. **Database** (recommended): Lightsail → Databases → **PostgreSQL 17**, Standard plan, same region, **public mode off**. Note the endpoint, user and password. It includes daily backups and point-in-time restore.
   - Cheaper alternative: install Postgres on the instance (`sudo apt install postgresql`) and turn on Lightsail **automatic snapshots** for the instance.
4. **DNS** at your domain registrar: `A` records for `@`, `www`, `admin` and `api` → the static IP.

## 2. Prepare the server (once)

SSH in (Lightsail → Connect, or `ssh ubuntu@<static-ip>`):

```bash
# Node 22 + pnpm, nginx, certbot, pm2
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs nginx certbot python3-certbot-nginx git
sudo corepack enable && corepack prepare pnpm@11.20.0 --activate
sudo npm i -g pm2

# 2 GB swap so builds never run out of memory
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Code
cd ~ && git clone https://github.com/tarundeepsinghh/satin.git && cd satin
```

For a private repo, add a read-only **deploy key** (`ssh-keygen -t ed25519`, then GitHub → repo → Settings → Deploy keys) and clone with the `git@github.com:` URL.

## 3. Environment files (once, never committed)

Generate long random secrets with `openssl rand -base64 32`.

**`apps/api/.env`**

```ini
NODE_ENV=production
PORT=4100
TZ=Asia/Kolkata
DATABASE_URL=postgres://dbmasteruser:<password>@<endpoint>:5432/satin?sslmode=verify-full
ADMIN_ORIGIN=https://admin.satinbysukhmani.com
WEB_ORIGIN=https://www.satinbysukhmani.com
ENQUIRY_API_KEY=<random secret A>
# Website catalogue: product photos, and what the admin's Publish button runs
UPLOAD_DIR=./uploads
SITE_REBUILD_COMMAND=bash ../../deploy/publish-site.sh
# Payment gateways: leave empty for now (payments are requested on WhatsApp). See section 6.
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
PAYPAL_CLIENT_ID=
PAYPAL_CLIENT_SECRET=
PAYPAL_ENV=live
CASHFREE_APP_ID=
CASHFREE_SECRET_KEY=
CASHFREE_ENV=production
```

The managed database uses Amazon's certificate authority. Download it once and let Node trust it:

```bash
sudo curl -o /etc/ssl/certs/rds-global-bundle.pem https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem
echo 'NODE_EXTRA_CA_CERTS=/etc/ssl/certs/rds-global-bundle.pem' >> apps/api/.env
```

Create the database itself once: `psql "postgres://dbmasteruser:<password>@<endpoint>:5432/postgres?sslmode=require" -c 'create database satin'`.

**`apps/web/.env`**

```ini
PUBLIC_SITE_URL=https://www.satinbysukhmani.com
PUBLIC_API_URL=https://api.satinbysukhmani.com
SATIN_API_URL=http://127.0.0.1:4100
ENQUIRY_API_KEY=<random secret A — the same value as the API>
# Optional email copy of each enquiry
RESEND_API_KEY=
ENQUIRY_TO_EMAIL=
ENQUIRY_FROM_EMAIL=
```

**`apps/admin/.env.production`**

```ini
NEXT_PUBLIC_API_URL=https://api.satinbysukhmani.com
NEXT_PUBLIC_SITE_URL=https://www.satinbysukhmani.com
```

## 4. First deploy

```bash
cd ~/satin
bash deploy/deploy.sh                       # install, build, migrate, start
pm2 startup systemd -u ubuntu --hp /home/ubuntu   # run the command it prints, so pm2 starts on boot

# The owner's admin login (choose your own password; at least 10 characters)
(cd apps/api && pnpm db:seed --email you@example.com --name "Sukhmani Kaur" --password '<your password>')

# Move the catalogue (products, collections, photos) from the repo's Markdown into the database, once.
# From then on it is edited in the admin (Website → Products). Then rebuild the storefront from it:
(cd apps/api && pnpm db:import-catalog)
bash deploy/publish-site.sh
```

nginx and HTTPS:

```bash
sudo cp deploy/nginx/satin.conf /etc/nginx/sites-available/satin.conf
sudo ln -s /etc/nginx/sites-available/satin.conf /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo chmod o+x /home/ubuntu           # lets nginx read the built files
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d satinbysukhmani.com -d www.satinbysukhmani.com -d admin.satinbysukhmani.com -d api.satinbysukhmani.com
```

Certbot renews certificates automatically.

## 5. Every later deploy

```bash
cd ~/satin && bash deploy/deploy.sh
```

It pulls `main`, rebuilds, applies any new database migrations and reloads pm2 without downtime for the storefront. Logs: `pm2 logs satin-api`, `pm2 logs satin-web`.

### Publishing website changes

Products, collections, the homepage and SEO are edited in the admin under **Website**. They reach the live site when someone presses **Publish** in the admin header: the API runs `deploy/publish-site.sh`, which pulls the catalogue from the API (`pnpm sync` in `apps/web` → `apps/web/.catalog/`), builds the storefront into `dist-next` and swaps it in only if the build succeeds. It takes a minute or two; the Publish menu shows progress and, if it fails, the build log.

Product photos live in `apps/api/uploads` (served by nginx at `/uploads/`). Back that folder up with the database, e.g. a nightly `rsync` or Lightsail instance snapshots.

## 6. Payment gateways

Optional. Without any keys (the current setup), "Request payment" in the admin sends the amount on WhatsApp, UPI is shared in the chat, and staff press **Mark paid** when the money arrives. Adding a gateway's keys turns on online checkout links for new requests. After changing keys: `pm2 restart satin-api`.

| Gateway | Currencies | Keys | Webhook URL |
| --- | --- | --- | --- |
| Razorpay | INR + international cards (all listed currencies) | Dashboard → Account & Settings → API Keys | `https://api.satinbysukhmani.com/webhooks/razorpay`, events `payment.captured` and `order.paid`, with a webhook secret → `RAZORPAY_WEBHOOK_SECRET` |
| PayPal | USD, GBP, EUR, AED, CAD, AUD, SGD (not INR) | developer.paypal.com → Apps & Credentials (Live) | Not needed: payments are captured when the customer approves |
| Cashfree | INR | Merchant dashboard → Developers → API Keys | `https://api.satinbysukhmani.com/webhooks/cashfree` (payment success) |

Test with sandbox keys first (`PAYPAL_ENV=sandbox`, `CASHFREE_ENV=sandbox`, Razorpay test keys), then switch to live keys.

## 7. Backups and health

- **Database**: the managed database keeps automatic daily backups (7 days). For Postgres on the instance, add a nightly `pg_dump` cron and turn on instance snapshots.
- **Health check**: `https://api.satinbysukhmani.com/health` returns `{"ok":true}` when the API and database are up. Point a free uptime monitor (e.g. UptimeRobot) at it.
- **Optional error tracking**: run `npx @nestjs/observe link` in `apps/api` to connect NestJS Observe; it writes its keys into `apps/api/.env`.
