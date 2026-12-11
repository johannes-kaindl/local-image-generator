#!/usr/bin/env bash
# Misst auf einem Omarchy-Rechner, womit Fantasi Bilder erzeugt und ob das Plugin den Dienst ansprechen kann
# (Server-Modus = A1111-API, ComfyUI-Modus = ComfyUI-API, sonst fremde Schnittstelle).
#
# Nur lesend: liest Skripte, Konfiguration, Prozesse und Ports, schickt an lauschende lokale Ports nur GET-Anfragen.
# Ändert nichts, installiert nichts, lädt kein Modell, schreibt keine Datei. Von `omarchy models` wird die Hilfe und
# der Quelltext gelesen; der Befehl ohne `--help` läuft nur mit `--mit-liste` (dann `omarchy models list`), weil ein
# unbekannter Unterbefehl eine Einrichtung öffnen könnte.
#
# Aufruf (auf dem Omarchy-Rechner), am besten einmal bei geschlossenem Fantasi und einmal während Fantasi offen ist
# und gerade ein Bild erzeugt hat:
#   bash omarchy-messung.sh 2>&1 | tee ~/omarchy-messung.txt
set -u

MIT_LISTE=0
[ "${1:-}" = "--mit-liste" ] && MIT_LISTE=1

kopf() { printf '\n===== %s =====\n' "$1"; }
hat() { command -v "$1" >/dev/null 2>&1; }
# Zeilen mit Geheimnissen unkenntlich machen, bevor sie in der Ausgabe landen.
maskiere() { sed -E 's/((token|key|secret|password|authorization)[A-Za-z_-]*["'\'']?[[:space:]]*[:=][[:space:]]*).*/\1<maskiert>/I'; }
muster='fantasi|comfy|stable-?diffusion|sd-server|a1111|forge|flux|z-?image|diffusers'

kopf "System"
uname -srm
[ -r /etc/os-release ] && grep -E '^(NAME|VERSION|PRETTY_NAME)=' /etc/os-release
hat omarchy-version && omarchy-version </dev/null
hat nvidia-smi && nvidia-smi --query-gpu=name,memory.total,memory.used --format=csv,noheader
free -h 2>/dev/null | head -2

kopf "omarchy models (Hilfe und Quelltext)"
if hat omarchy; then
  command -v omarchy
  timeout 15 omarchy models --help </dev/null 2>&1 | head -60
  if [ "$MIT_LISTE" = 1 ]; then
    echo "--- omarchy models list ---"
    timeout 30 omarchy models list </dev/null 2>&1 | head -60
  fi
else
  echo "Befehl omarchy nicht gefunden"
fi
for ordner in "${OMARCHY_PATH:-$HOME/.local/share/omarchy}/bin" /usr/share/omarchy/bin /usr/local/bin /usr/bin; do
  [ -d "$ordner" ] || continue
  for f in "$ordner"/omarchy*model* "$ordner"/omarchy*fantasi* "$ordner"/*fantasi*; do
    [ -f "$f" ] || continue
    echo "--- $f ---"
    if grep -Iq . "$f" 2>/dev/null; then head -150 "$f" | maskiere; else file "$f"; fi
  done
done

kopf "Fantasi: Paket, Starter, Dienste"
hat pacman && pacman -Qs 'fantasi|comfyui|stable-diffusion|omarchy' 2>/dev/null
hat pacman && pacman -Qlq fantasi 2>/dev/null | grep -Ev '/$|/icons/|/locale/' | head -60
for d in /usr/share/applications "$HOME/.local/share/applications"; do
  grep -ils fantasi "$d"/*.desktop 2>/dev/null | while read -r f; do echo "--- $f ---"; grep -E '^(Name|Exec|TryExec)=' "$f"; done
done
hat systemctl && { systemctl --user list-unit-files --no-pager 2>/dev/null; systemctl list-unit-files --no-pager 2>/dev/null; } | grep -iE "$muster"

kopf "Konfiguration"
find "$HOME/.config" "$HOME/.local/share" "$HOME/.local/state" -maxdepth 2 \( -iname '*fantasi*' -o -iname '*comfy*' \) 2>/dev/null | while read -r d; do
  echo "--- $d"
  find "$d" -maxdepth 3 -type f \( -name '*.json' -o -name '*.toml' -o -name '*.yaml' -o -name '*.yml' -o -name '*.conf' -o -name '*.ini' -o -name '*.env' \) -size -64k 2>/dev/null | head -20 | while read -r f; do
    echo "-- $f"; head -60 "$f" | maskiere
  done
done

kopf "Modelldateien (nur Namen und Größe)"
find "$HOME" /var/lib /opt /usr/share -xdev -maxdepth 8 -type f \( -iname '*.safetensors' -o -iname '*.gguf' -o -iname '*.ckpt' \) -size +500M 2>/dev/null | grep -iE "$muster" | head -30 | while read -r f; do du -h "$f"; done

kopf "Laufende Prozesse"
ps -eo pid,user,args 2>/dev/null | grep -iE "$muster" | grep -vE 'grep|omarchy-messung' | cut -c1-300 | maskiere

kopf "Lauschende TCP-Ports"
if hat ss; then ss -ltnp 2>/dev/null; else netstat -ltnp 2>/dev/null; fi
echo "--- Unix-Sockets mit passendem Namen ---"
hat ss && ss -lxp 2>/dev/null | grep -iE "$muster"

kopf "Schnittstellen-Probe (nur GET, nur 127.0.0.1)"
ports=$( { if hat ss; then ss -ltnH 2>/dev/null | awk '{print $4}' | sed -E 's/.*:([0-9]+)$/\1/'; fi; printf '%s\n' 7860 7861 8188 8000 8080; } | grep -E '^[0-9]+$' | sort -un )
for port in $ports; do
  for pfad in /sdapi/v1/options /sdapi/v1/sd-models /system_stats /object_info/CheckpointLoaderSimple /v1/models /openapi.json /; do
    antwort=$(curl -s --max-time 3 -o /dev/null -w '%{http_code} %{content_type}' "http://127.0.0.1:$port$pfad" 2>/dev/null)
    case "$antwort" in
      000*) break ;; # kein HTTP auf diesem Port
      2*) echo "Port $port $pfad -> $antwort"
          curl -s --max-time 3 "http://127.0.0.1:$port$pfad" 2>/dev/null | head -c 300 | maskiere; echo ;;
    esac
  done
done

kopf "Auswertung"
cat <<'ENDE'
Treffer auf /sdapi/v1/options      -> A1111-kompatibel: Server-Modus des Plugins genügt, nur Doku.
Treffer auf /system_stats          -> ComfyUI: ComfyUI-Modus genügt (Workflow aus ComfyUI exportieren), nur Doku.
Nur /v1/models oder /openapi.json  -> eigene Schnittstelle: Ausgabe an die Task hängen, Backend-Entwurf.
Kein HTTP-Port, auch während Fantasi erzeugt -> Fantasi rechnet im eigenen Prozess; dann hilft nur ein
                                      eigener Dienst (ComfyUI) neben Fantasi oder ein Kommandozeilen-Weg.
ENDE
