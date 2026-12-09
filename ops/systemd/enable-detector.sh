#!/usr/bin/env bash
# Start the bird counter on the VPS (owner, 9 Dec 2026): birds, panting, eggs and cracked eggs, on the CPU.
# Copy the four model folders from the owner's computer to ~/models first (see docs/CAMERA_VISION.md), then run once,
# from the live release:
#   sudo bash "$(systemctl show flockence.service -p WorkingDirectory --value)/ops/systemd/enable-detector.sh" /home/flockadmin/models
#
# It checks memory and disk, puts code, models and Python in /opt/flockence-detector, writes the private settings to
# /etc/flockence/detector.env, installs flockence-detector.service, adds VISION_DETECTOR, DETECTOR_URL and the shared
# token to the app's .env (backed up first) and restarts Flockence only if .env changed. No secret is printed.
# Run it again after a release that changes services/detector; it keeps the token and the models.
set -euo pipefail
umask 077
export PATH=/usr/local/bin:/usr/bin:/bin
die() { printf 'STOPPED: %s\n' "$*" >&2; exit 1; }
say() { printf '==> %s\n' "$*"; }
[[ $(id -u) == 0 ]] || die "Run with sudo."
models_in=${1:-}

service=flockence.service
app=$(systemctl show "$service" -p WorkingDirectory --value)
pid=$(systemctl show "$service" -p MainPID --value)
[[ -n $app && -d $app && $app == /opt/* ]] || die "Could not find the live Flockence release."
[[ $pid =~ ^[1-9][0-9]*$ ]] || die "Flockence is not running. Start it first."
src=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
repo=$(cd -- "$src/../.." && pwd -P)
[[ -f $src/flockence-detector.service && -f $repo/services/detector/app.py ]] || die "Run this from a Flockence release checkout."
envfile=$app/.env
[[ -f $envfile ]] || die "The live release has no .env file."

home=/opt/flockence-detector
names=(birds-mix-2026-12-09 panting-2026-12-09 eggs-2026-12-09 cracked-eggs-2026-12-09)
vars=(DETECTOR_WEIGHTS PANTING_WEIGHTS EGG_WEIGHTS CRACKED_WEIGHTS)

say "Checking memory and disk"
avail=$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)
disk=$(df -Pm /opt | awk 'NR==2 {print $4}')
echo "    Memory available: ${avail} MB (the counter needs about 1500 MB). Free disk on /opt: ${disk} MB (needs 3000 MB)."
(( avail >= 1500 )) || die "Not enough free memory. Nothing was changed."
(( disk >= 3000 )) || die "Not enough free disk. Nothing was changed."

say "Models"
install -d -o flockence -g flockence -m 750 "$home" "$home/models"
for name in "${names[@]}"; do
  dest=$home/models/$name/checkpoint_best_total.pth
  if [[ -n $models_in && -f $models_in/$name/checkpoint_best_total.pth ]]; then
    install -d -o flockence -g flockence -m 750 "$home/models/$name"
    install -o flockence -g flockence -m 640 "$models_in/$name/checkpoint_best_total.pth" "$dest"
    [[ -f $models_in/$name/report.json ]] && install -o flockence -g flockence -m 640 "$models_in/$name/report.json" "$home/models/$name/report.json"
  fi
  [[ -f $dest ]] || die "Missing $name. Copy the model folders to ~/models first and give that folder to this script."
  size=$(stat -c %s "$dest")
  (( size > 100000000 )) || die "$name looks incomplete ($size bytes). Copy it again."
  echo "    $name: $(( size / 1048576 )) MB, sha256 $(sha256sum "$dest" | cut -c1-12)"
done

say "Code"
install -d -o flockence -g flockence -m 750 "$home/app"
for f in app.py detector_core.py; do install -o flockence -g flockence -m 640 "$repo/services/detector/$f" "$home/app/$f"; done
echo "    From $(git -C "$repo" rev-parse --short HEAD 2>/dev/null || echo "$repo")"

say "Python (CPU only; the first run downloads about 900 MB)"
if ! python3 -m venv --help >/dev/null 2>&1 || ! python3 -c 'import ensurepip' >/dev/null 2>&1; then
  apt-get install -y -q python3-venv >/dev/null
fi
[[ -x $home/venv/bin/python ]] || sudo -u flockence -H python3 -m venv "$home/venv"
pip() { sudo -u flockence -H "$home/venv/bin/pip" --disable-pip-version-check -q "$@"; }
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
# Plain rfdetr only, never rfdetr[plus] (other licence); versions as in services/detector/requirements.txt.
pip install "$(grep -E '^fastapi==' "$repo/services/detector/requirements.txt")" \
  "$(grep -E '^uvicorn==' "$repo/services/detector/requirements.txt")" \
  "$(grep -E '^rfdetr==' "$repo/services/detector/requirements.txt")"
echo "    rfdetr $("$home/venv/bin/python" -c 'import importlib.metadata as m; print(m.version("rfdetr"))'), torch $("$home/venv/bin/python" -c 'import torch; print(torch.__version__)')"

# Is a setting present in the app (running service or .env)? Prints yes or no, never the value.
has() {
  if tr '\0' '\n' < "/proc/$pid/environ" | grep -q "^$1=."; then echo yes; return; fi
  grep -Eq "^[[:space:]]*(export[[:space:]]+)?$1=[\"']?[^\"' ]" "$envfile" && echo yes || echo no
}
get() { grep -E "^[[:space:]]*(export[[:space:]]+)?$1=" "$envfile" | tail -1 | cut -d= -f2- | tr -d "\"'" || true; }

say "Private settings"
install -d -m 750 -g flockence /etc/flockence
detenv=/etc/flockence/detector.env
token=""
[[ -f $detenv ]] && token=$(grep -E '^DETECTOR_TOKEN=' "$detenv" | cut -d= -f2- || true)
[[ -z $token ]] && token=$(get DETECTOR_TOKEN)
if [[ ${#token} -lt 32 ]]; then token=$(openssl rand -hex 32); echo "    Created the private detector token."; else echo "    Detector token: kept."; fi
{
  echo "DETECTOR_TOKEN=$token"
  for i in "${!names[@]}"; do echo "${vars[$i]}=$home/models/${names[$i]}/checkpoint_best_total.pth"; done
  echo "DETECTOR_THREADS=2"
  echo "OMP_NUM_THREADS=2"
} > "$detenv.new"
chown root:flockence "$detenv.new"; chmod 640 "$detenv.new"; mv "$detenv.new" "$detenv"

say "Starting flockence-detector.service"
install -m 644 "$src/flockence-detector.service" /etc/systemd/system/flockence-detector.service
systemctl daemon-reload
systemctl enable flockence-detector.service >/dev/null
systemctl restart flockence-detector.service
auth="Authorization: Bearer $token"
ok=no
for _ in $(seq 1 30); do
  if curl -fsS --max-time 5 -H @<(echo "$auth") http://127.0.0.1:8090/health >/tmp/detector-health.$$ 2>/dev/null; then ok=yes; break; fi
  sleep 2
done
[[ $ok == yes ]] || { journalctl -u flockence-detector.service -n 20 --no-pager -o cat; die "The counter did not start (log above). The site is unchanged."; }
echo "    Health: $(cat /tmp/detector-health.$$)"; rm -f /tmp/detector-health.$$

say "Loading the four models once (the first time takes up to a minute)"
pic=$(sudo -u flockence "$home/venv/bin/python" -c 'import io,base64; from PIL import Image; b=io.BytesIO(); Image.new("RGB",(640,480),(120,110,90)).save(b,"JPEG"); print(base64.b64encode(b.getvalue()).decode())')
started=$(date +%s)
curl -fsS --max-time 180 -H @<(echo "$auth") -H 'Content-Type: application/json' \
  -d "{\"images\":[\"$pic\"],\"panting\":true,\"eggs\":true}" http://127.0.0.1:8090/detect >/dev/null \
  || { journalctl -u flockence-detector.service -n 20 --no-pager -o cat; die "The models did not load (log above). The site is unchanged."; }
echo "    Loaded in $(( $(date +%s) - started )) s."
# How long a real check takes: 3 pictures, birds only (ordinary checks), then with all four models (heat check on an
# egg camera). The app gives up after 12 s and the check goes on without counts, so both should be well under that.
timed() {
  local t0; t0=$(date +%s%N)
  curl -fsS --max-time 60 -H @<(echo "$auth") -H 'Content-Type: application/json' \
    -d "{\"images\":[\"$pic\",\"$pic\",\"$pic\"]$1}" http://127.0.0.1:8090/detect >/dev/null
  echo $(( ($(date +%s%N) - t0) / 1000000 ))
}
birds_ms=$(timed "")
all_ms=$(timed ',"panting":true,"eggs":true')
echo "    A check of 3 pictures: ${birds_ms} ms birds only (the app waits 12000), ${all_ms} ms with all four models (it waits 28000)."
(( birds_ms < 10000 && all_ms < 25000 )) || echo "    WARNING: a check is close to the app's limit. Counts may sometimes be skipped; tell the developer."
echo "    Counter memory: $(( $(systemctl show flockence-detector.service -p MemoryCurrent --value) / 1048576 )) MB. Server memory available now: $(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo) MB."

say "Connecting Flockence to the counter"
changed=no
backup=""
set_setting() {
  if [[ $(get "$1") == "$2" ]]; then return; fi
  if [[ -z $backup ]]; then
    backup=/var/backups/flockence-env-before-detector-$(date -u +%Y%m%dT%H%M%SZ)
    install -d -m 700 /var/backups
    cp -p "$envfile" "$backup"
  fi
  sed -i -E "/^[[:space:]]*(export[[:space:]]+)?$1=/d" "$envfile"
  [[ -z $(tail -c1 "$envfile") ]] || printf '\n' >> "$envfile"
  printf '%s=%s\n' "$1" "$2" >> "$envfile"
  changed=yes
}
set_setting VISION_DETECTOR on
set_setting DETECTOR_URL http://127.0.0.1:8090
set_setting DETECTOR_TOKEN "$token"
if [[ $changed == yes ]]; then
  chown --reference="$backup" "$envfile"; chmod --reference="$backup" "$envfile"
  echo "    Added the counter settings (backup of .env: $backup). Restarting Flockence."
  systemctl restart "$service"
  for _ in $(seq 1 60); do curl -fsS -o /dev/null --max-time 5 "http://127.0.0.1:3002/login" && break; sleep 2; done
  echo "    https://flockence.com/login answered: $(curl -s -o /dev/null -w '%{http_code}' --max-time 10 https://flockence.com/login)"
else
  echo "    Already connected."
fi

say "Done. On https://flockence.com/vision, switch on the bird counter for the farm."
echo "    Stop it any time: sudo systemctl disable --now flockence-detector.service"
echo "    Its log: sudo journalctl -u flockence-detector.service -n 50 --no-pager"
