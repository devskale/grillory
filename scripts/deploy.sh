#!/usr/bin/env bash
#
# deploy.sh — bauen + atomar ausliefern (nginx liefert ein Verzeichnis statisch aus).
#
#   ./scripts/deploy.sh stage          → BASE=/grillory-stage → https://rokkasa.com/grillory-stage/
#   ./scripts/deploy.sh live           → BASE=/grillory       → https://rokkasa.com/grillory/
#   ./scripts/deploy.sh stage --dry    → alles außer dem Upload (Build + Checks)
#
# stage: der Arbeitsstand (committet oder nicht) — das, was im Editor „auf Staging" ging.
# live:  NUR aus einem committeten, sauberen Stand (Rollback = git revert + erneut live).
# Immer CMS-frei: CARET_EDIT wird hier nie gesetzt, Editor-Marker erreichen keinen Deploy.
# Löscht nie .astro/ — der laufende Editor-Daemon hält dort seinen Zustand.
set -euo pipefail
cd "$(dirname "$0")/.."

TARGET="${1:-}"
case "$TARGET" in
  stage) BASE=/grillory-stage; DIR=grillory-stage ;;
  live)  BASE=/grillory;       DIR=grillory ;;
  *) echo "Usage: ./scripts/deploy.sh stage|live [--dry]"; exit 1 ;;
esac
DRY=0
for a in "${@:2}"; do
  case "$a" in
    --dry) DRY=1 ;;
    *) echo "Unbekanntes Argument: $a"; exit 1 ;;
  esac
done

# Host und Verzeichnis sind Infrastruktur und stehen NICHT im Repo: .env (Vorlage .env.example).
#   DEPLOY_HOST=<ssh-Alias>   DEPLOY_WEBROOT=<das von nginx ausgelieferte Verzeichnis>
[ -f .env ] && { set -a; . ./.env; set +a; }
HOST="${DEPLOY_HOST:-}"
WEBROOT="${DEPLOY_WEBROOT:-}"
URL="https://rokkasa.com$BASE/"

# Live nur aus einem Commit: was online ist, muss ein Git-Stand sein.
if [ "$TARGET" = live ] && [ -n "$(git status --porcelain)" ]; then
  echo "❌ live: der Tree ist nicht sauber — live geht nur aus einem committeten Stand."
  git status --short | head -10
  exit 1
fi

echo "==> Build (BASE=$BASE, CMS-frei) ..."
rm -rf dist
LOG="${TMPDIR:-/tmp}/grillory-deploy-$TARGET.log"
if ! env -u CARET_EDIT BASE="$BASE" SITE_URL=https://rokkasa.com pnpm run build >"$LOG" 2>&1; then
  echo "❌ Build fehlgeschlagen — $LOG"; tail -20 "$LOG"; exit 1
fi

echo "==> Checks am gerenderten dist/ ..."
OTHER=/grillory; [ "$BASE" = /grillory ] && OTHER=/grillory-stage
FAIL=0
# Präfix mit Grenze: "/grillory" darf "…/grillory-stage/…" nicht als Treffer werten.
if grep -rqE "(href|src)=\"${OTHER}(/|\")" dist --include='*.html'; then echo "❌ falsches Basis-Präfix $OTHER im Build"; FAIL=1; fi
if grep -rq 'data-caret' dist --include='*.html'; then echo "❌ data-caret-Marker im Build"; FAIL=1; fi
if grep -rqE '(href|src)="\{' dist --include='*.html'; then echo "❌ ungerenderte {…}-Literale im Build"; FAIL=1; fi
if ! grep -q "href=\"$BASE/favicon.svg\"" dist/index.html; then echo "❌ Startseite trägt nicht $BASE"; FAIL=1; fi
[ "$FAIL" = 0 ] || exit 1
echo "    clean ✓ ($BASE)"

if [ "$DRY" = 1 ]; then
  echo "✅ dry: Build + Checks ok, kein Upload — Ziel wäre $URL"
  exit 0
fi

if [ -z "$HOST" ] || [ -z "$WEBROOT" ]; then
  echo "❌ DEPLOY_HOST / DEPLOY_WEBROOT fehlen in .env (Vorlage: .env.example)"; exit 1
fi

echo "==> Upload nach $HOST:$WEBROOT/$DIR (Swap über /tmp) ..."
# rsync -a übernimmt die Rechte des Quellordners (mktemp = 700) — daher setzt der
# Swap unten explizit a+rX, sonst liefert nginx 403.
STAGE="$(mktemp -d)"
cp -R dist/. "$STAGE/"
ssh "$HOST" 'rm -rf /tmp/grillory-deploy && mkdir -p /tmp/grillory-deploy'
rsync -a --delete "$STAGE/" "$HOST:/tmp/grillory-deploy/"
ssh "$HOST" "sudo rm -rf $WEBROOT/$DIR.new && sudo mv /tmp/grillory-deploy $WEBROOT/$DIR.new && sudo chown -R root:root $WEBROOT/$DIR.new && sudo chmod -R a+rX $WEBROOT/$DIR.new && sudo rm -rf $WEBROOT/$DIR && sudo mv $WEBROOT/$DIR.new $WEBROOT/$DIR"
rm -rf "$STAGE"

CODE="$(curl -s -o /dev/null -w '%{http_code}' "$URL" || true)"
echo "✅ $TARGET deployt → $URL (HTTP $CODE)"
[ "$CODE" = 200 ] || { echo "❌ $URL antwortet nicht mit 200"; exit 1; }
