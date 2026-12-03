# Putting Shape Walk online

## Vercel (from a GitHub repository)

Vercel serves the app as it is. Sign-in and the community run in `api/index.js`, a Vercel Function. Vercel Functions can't keep a file such as `shapewalk.db`, so accounts are kept in a free **Upstash Redis** database that you connect in the Vercel dashboard. It takes about 3 minutes:

1. Put all the files at the **top level** of the repository: `index.html`, the `api/` folder, `vercel.json` and the rest, not inside an extra folder. (If they are in a folder, set **Settings → General → Root Directory** to that folder.)
2. In Vercel, open the project → **Storage** tab → **Create Database** → **Upstash** → **Upstash for Redis** → choose the free plan and a region near you → **Create**.
3. **Connect** it to this project, for all environments (Production, Preview, Development). This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL` / `_TOKEN`) under **Settings → Environment Variables**. The function reads either pair.
4. **Deployments** → the latest one → **⋯ → Redeploy**. Environment variables only reach a deployment made after they were added.
5. Open the site. Under the Sign in button it should say *"Accounts are kept on the Shape Walk server, so you can sign in on any phone and the community is on."*

What the sign-in screen tells you:

| Message under the Sign in button | Meaning |
|---|---|
| …kept on the Shape Walk server… | Everything is live: accounts, sync between phones, community |
| …database isn't connected yet… | The function runs, but steps 2–4 aren't done (or the redeploy is missing) |
| …kept in the app's own database on this phone… | The function isn't deployed: the `api/` folder or `vercel.json` is missing, or the Root Directory is wrong |

**Accounts made before the database was connected** were kept on that phone. Log out, then sign in with the same username and password: the account and its walks move to the server, and the community switches on.

**Check the function directly:** open `https://YOUR-SITE.vercel.app/api/me`. `{"error":"Please sign in again."}` means it's live. `{"error":"storage-missing"}` means step 2–4. A Vercel 404 page means the function isn't deployed.

## Your own server instead of Vercel

`server.py` is the same account server for any host that runs Python and keeps files. It stores everything in `shapewalk.db`. It needs a host that:

1. runs Python 3.9 or later,
2. keeps files between restarts (so `shapewalk.db` isn't wiped), and
3. gives you an **https://** address (phones only allow GPS and "Add to Home Screen" over HTTPS).

## Option A: PythonAnywhere (free, about 10 minutes)

1. Create a free account at https://www.pythonanywhere.com.
2. **Files** tab: make a folder `shape-walk` and upload every file from this folder, including `icons/` and `shapewalk.db`. (Or upload the zip, open a **Bash console**, and run `unzip shape-walk.zip`.)
3. **Web** tab → **Add a new web app** → **Manual configuration** → pick the newest Python.
4. On the Web tab, open the **WSGI configuration file** link. Replace everything in it with:

   ```python
   import sys
   sys.path.insert(0, '/home/YOURNAME/shape-walk')
   from server import application
   ```

   Change `YOURNAME` to your PythonAnywhere username.
5. On the Web tab, under **Security**, switch on **Force HTTPS**.
6. Click **Reload**. Open `https://YOURNAME.pythonanywhere.com` on your phone.

## Option B: any VPS or home server

```
cd shape-walk
python3 server.py            # listens on port 8000
```

Use `PORT=9000 python3 server.py` for another port. Put it behind a web server that adds HTTPS (for example Caddy: `caddy reverse-proxy --from yourname.example.com --to localhost:8000`). To keep it running, use a systemd service or `tmux`.

For more traffic, run it under a WSGI server instead: `pip install gunicorn`, then `gunicorn -w 2 -b 127.0.0.1:8000 server:application`.

## Option C: Render, Railway, Fly.io

These work too. Start command: `python3 server.py` (they set `PORT` for you). Attach a **persistent disk** and point the database at it, for example `SHAPEWALK_DB=/data/shapewalk.db`. Without a persistent disk, accounts disappear on each deploy.

## The database

- `shapewalk.db` is a normal SQLite file. Download it to back it up. Open it with any SQLite tool (for example `sqlite3 shapewalk.db ".tables"`).
- It's never served to browsers: `server.py` refuses requests for it, for itself, and for these docs.
- Moving to a new host: copy `shapewalk.db` along with the other files. If it's missing, `server.py` creates a fresh empty one.
- Set `SHAPEWALK_DB=/some/path/shapewalk.db` to keep it somewhere else.

## After changing a file

Change `VERSION` at the top of `sw.js` (for example `shapewalk-v9`) and `APP_VERSION` in `app.js`, so phones fetch the new files.
