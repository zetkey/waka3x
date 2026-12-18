# Wakapi deployment

Self-contained Docker Compose setup for this checkout. Builds the image from the
source tree, so the running instance always includes the local commits (the
published `ghcr.io/muety/wakapi` image does **not**).

Data lives in the Docker volume `wakapi-data` (SQLite at `/data/wakapi.db`).

## Quick start (new server)

```bash
git clone <this repo> && cd wakapi/deploy
./deploy.sh init     # creates .env with a random password salt + cookie key
vi .env              # set WAKAPI_PUBLIC_URL, and WAKAPI_HOST_PORT if 3000 is taken
./deploy.sh up       # build, start, wait until healthy
```

The UI is then on `http://<server>:3000`. Create the first account there.

## Commands

| Command | What it does |
|---|---|
| `./deploy.sh init` | Creates `.env` with generated `WAKAPI_PASSWORD_SALT` and `WAKAPI_COOKIE_KEY` |
| `./deploy.sh up` | Builds the image, starts the container, waits for `/api/health` |
| `./deploy.sh update` | Rebuilds from the current source and recreates the container |
| `./deploy.sh down` | Stops and removes the container; the data volume is kept |
| `./deploy.sh backup` | Consistent snapshot of the database into `backups/` |
| `./deploy.sh restore backups/<file>.db` | Replaces the database with a backup |
| `./deploy.sh logs` | Follows container logs |
| `./deploy.sh status` | Container state and health |

## Updating to a new version

```bash
git pull
./deploy.sh update
```

`update` rebuilds the image and recreates the container; the database volume and
`.env` are untouched. Back up first if the release notes mention migrations:

```bash
./deploy.sh backup
```

## UI selection

Two UIs ship with this checkout, selected by `WAKAPI_UI`:

| Value | Templates |
|---|---|
| `legacy` (default) | Upstream Go templates in `views/` |
| `next` | `ui-next/views/*.tpl.html` overlaid at image build time, plus `ui-next/static/assets/ui/` |

Set it in `deploy/.env`:

```
WAKAPI_UI=next
```

or override it for a single command:

```bash
WAKAPI_UI=next ./deploy.sh update
```

Switching requires a rebuild (`./deploy.sh update`), because the templates and
built assets are baked into the image. Any other value aborts the deploy.
The built assets under `ui-next/static/assets/ui/` are committed, so deploying
does not need Node or Bun; after editing `ui-next/` sources run
`cd ui-next && bun run check` and commit the regenerated assets.

## Where the data lives

The database is a single SQLite file in the Docker volume `wakapi-data`:

| Where | Path |
|---|---|
| In the container | `/data/wakapi.db` |
| On the host | `/var/lib/docker/volumes/wakapi-data/_data/wakapi.db` |

The host path is only valid on a plain Linux Docker install. The portable way to
reach the file is through the volume: `docker run --rm -v wakapi-data:/data
alpine ls -l /data`.

## Backups

`./deploy.sh backup` takes a consistent snapshot using SQLite's own online
backup API. The instance **stays up** while it runs, and the snapshot is
written to `backups/wakapi-<timestamp>.db`. The 10 most recent snapshots are
kept, older ones are deleted.

The app runs SQLite in WAL mode, so a backup does not block the running
instance and vice versa. Should a long-running write (e.g. importing a large
WakaTime data dump) still hold the lock, `backup` retries three times before
giving up — a snapshot that fails does not touch the live database.

To restore:

```bash
./deploy.sh restore backups/wakapi-20250101-120000.db
```

`restore` stops the instance, replaces the database file and starts the
instance again.

### Scheduling

`backup` is non-interactive and safe to run from cron. Use an absolute path:

```cron
30 3 * * * /opt/wakapi/deploy/deploy.sh backup >> /opt/wakapi/deploy/backup.log 2>&1
```

Copy snapshots off the machine as well — they protect against losing the disk:

```cron
0 4 * * * rsync -a /opt/wakapi/deploy/backups/ backup@example.com:/backups/wakapi/
```

## WakaTime OAuth 2 integration

Wakapi can relay heartbeats to the official WakaTime service and import WakaTime
history via OAuth 2. This is separate from OIDC login: it is configured per
Wakapi account under **Settings → Integrations → WakaTime**.

1. Create an OAuth app at <https://wakatime.com/apps>.
2. Set its callback URL to:

   ```
   <WAKAPI_PUBLIC_URL>/settings/oauth/wakatime/callback
   ```

   For the default local deployment this is
   `http://localhost:3001/settings/oauth/wakatime/callback`.
3. Put the generated credentials into `deploy/.env`:

   ```
   WAKAPI_WAKATIME_CLIENT_ID=<client id>
   WAKAPI_WAKATIME_CLIENT_SECRET=<client secret>
   ```

4. Apply the change with `./deploy.sh update` (or restart the container with the
   new environment). The **Connect with WakaTime** button appears under
   Settings → Integrations once both values are set.

The client id and secret stay in `.env` and are never committed.

## HTTPS

Wakapi should run behind a reverse proxy (Caddy, nginx, Traefik). Set in `.env`:

```
WAKAPI_PUBLIC_URL=https://stats.example.com
WAKAPI_INSECURE_COOKIES=false
```

and bind the app to localhost only:

```
WAKAPI_BIND_ADDR=127.0.0.1
```

## Notes

* `WAKAPI_PASSWORD_SALT` is the password-hash pepper. Changing it invalidates all
  existing passwords, so never regenerate it after the first start.
* `WAKAPI_COOKIE_KEY` is base64-encoded and must decode to at least 32 bytes.
  Keep it stable, otherwise sessions and cookies break on every restart.
* More configuration options: see the table in the top-level `README.md`.
* SMTP for password-reset mails can be enabled in `.env` (see `.env.example`).
