#!/bin/zsh
# Local launcher for macOS. Keep this window open while playing.
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
url=http://127.0.0.1:8085/
velocity_running() {
  curl -fsS "${url}index.html" 2>/dev/null | grep -Fq '<meta name="application-name" content="Velocity">'
}
if velocity_running; then
  open "$url"
  exit
fi
if ! command -v python3 >/dev/null; then
  echo 'This local server requires Python 3.'
  exit 1
fi
python3 -m http.server 8085 --bind 127.0.0.1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for attempt in {1..30}; do
  if velocity_running; then
    open "$url"
    wait "$server"
    exit
  fi
  sleep 0.1
done
echo 'Unable to start Velocity on local port 8085.'
exit 1
