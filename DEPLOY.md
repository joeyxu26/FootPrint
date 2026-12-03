# Putting Shape Walk online

Shape Walk is now one small Python program (`server.py`) that serves the app **and** keeps accounts in `shapewalk.db`. It needs a host that:

1. runs Python 3.9 or later,
2. keeps files between restarts (so `shapewalk.db` isn't wiped), and
3. gives you an **https://** address (phones only allow GPS and "Add to Home Screen" over HTTPS).

Static-only hosts (Netlify Drop, GitHub Pages, Cloudflare Pages) can't run `server.py`. On those, the app still works, but only in **Use on this phone only** mode, without accounts or the community.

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

Change `VERSION` at the top of `sw.js` (for example `shapewalk-v7`), so phones fetch the new files.
