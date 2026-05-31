# VaultChat — Deploy Guide (Vercel + Render)

## Step 1 — Push to GitHub

```bash
cd vaultchat-v2
git init
git add .
git commit -m "initial commit"
# Create repo on github.com then:
git remote add origin https://github.com/YOUR_USERNAME/vaultchat.git
git push -u origin main
```

---

## Step 2 — Deploy Backend on Render (Free)

1. Go to **render.com** → Sign up with GitHub
2. Click **New** → **Web Service**
3. Connect your GitHub repo
4. Set these settings:
   - **Name**: `vaultchat-api`
   - **Root Directory**: `apps/api`
   - **Runtime**: `Node`
   - **Build Command**: `npm install && npx prisma generate && npm run build`
   - **Start Command**: `node dist/index.js`
   - **Plan**: Free

5. Add **Environment Variables** (click "Add Environment Variable"):

| Key | Value |
|-----|-------|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | your Supabase connection string |
| `JWT_SECRET` | any random 32+ char string |
| `JWT_REFRESH_SECRET` | any different random 32+ char string |
| `CLIENT_URL` | https://your-app.vercel.app (fill after Step 3) |
| `PORT` | `4000` |
| `UPSTASH_REDIS_REST_URL` | from upstash.com (optional but recommended) |
| `UPSTASH_REDIS_REST_TOKEN` | from upstash.com (optional but recommended) |

6. Click **Deploy**
7. Wait ~3 min. You'll get a URL like: `https://vaultchat-api.onrender.com`
8. Test it: open `https://vaultchat-api.onrender.com/api/health` — should show `{"ok":true}`

---

## Step 3 — Deploy Frontend on Vercel (Free)

1. Go to **vercel.com** → Sign up with GitHub
2. Click **Add New** → **Project**
3. Import your GitHub repo
4. Set these settings:
   - **Framework Preset**: Next.js
   - **Root Directory**: `apps/web`
   - **Build Command**: `npm run build`
   - **Output Directory**: `.next`

5. Add **Environment Variables**:

| Key | Value |
|-----|-------|
| `NEXT_PUBLIC_API_URL` | `https://vaultchat-api.onrender.com` |

6. Click **Deploy**
7. You'll get a URL like: `https://vaultchat.vercel.app`

---

## Step 4 — Connect them together

1. Go back to **Render** → your `vaultchat-api` service
2. **Environment** → update `CLIENT_URL` to your Vercel URL:
   ```
   CLIENT_URL=https://vaultchat.vercel.app
   ```
3. Click **Save Changes** → Render auto-redeploys

---

## Step 5 — Run DB migration on production

In Render dashboard → your service → **Shell** tab:
```bash
npx prisma db push
```

Or run locally with your production DATABASE_URL:
```bash
DATABASE_URL="your-supabase-url" npx prisma db push
```

---

## Step 6 — Test production

1. Open `https://vaultchat.vercel.app`
2. Register an account
3. Create a room → share the 8-char code
4. Open in incognito → join with the code
5. Send encrypted messages ✓

---

## Optional — Custom domain

**Vercel**: Project Settings → Domains → Add `vaultchat.yourdomain.com`
**Render**: Service Settings → Custom Domain → Add `api.vaultchat.yourdomain.com`

Then update `CLIENT_URL` and `NEXT_PUBLIC_API_URL` to match.

---

## Notes

- Render free tier **sleeps after 15 min** of inactivity → first request takes ~30s to wake up
- To avoid this: upgrade to Render Starter ($7/mo) or use Railway instead
- Vercel free tier is always-on, no issue there
- Supabase free tier pauses after 1 week of inactivity → keep using it regularly
