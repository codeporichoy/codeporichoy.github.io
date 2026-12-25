# 🛠 Part 6: Project ও Revision

ঢুকলেও যেন কিছু না পায়, আর ঢোকার আগেই যেন ধরা পড়ে: দুটিই এখন জানেন।

## প্রজেক্ট: নিজের app-এ আক্রমণ, তারপর তালা

একটি ইচ্ছা করে দুর্বল app-এ (যা URL-এ পাওয়া কমান্ড চালায়!) "চোর" হয়ে ঢুকুন, তারপর তালা দিয়ে দেখুন ক্ষতি কতটা কমে। **শুধু নিজের computer-এ, `127.0.0.1`-এ।**

::: details একটি সমাধান
```bash
mkdir weak && cd weak
cat > app.py <<'END'
import subprocess
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import unquote

class Weak(BaseHTTPRequestHandler):
    def do_GET(self):  # never do this in a real app!
        out = subprocess.run(unquote(self.path[1:]), shell=True, capture_output=True, text=True, timeout=5)
        self.send_response(200); self.end_headers()
        self.wfile.write((out.stdout + out.stderr).encode())
    def log_message(self, *args): pass

HTTPServer(("", 8000), Weak).serve_forever()
END
thief() { curl -s "localhost:8080/$(printf '%s' "$1" | jq -sRr @uri)"; }

docker run -d --name open -p 127.0.0.1:8080:8000 -e DB_PASSWORD=demo -v "$PWD":/app python:3.14-slim python /app/app.py > /dev/null; sleep 2
echo "--- without locks"
thief "id -un"; thief "env | grep PASSWORD"; thief "echo '# hacked' >> /app/app.py && tail -1 /app/app.py"
docker rm -f open > /dev/null; sed -i '$d' app.py

docker run -d --name locked -p 127.0.0.1:8080:8000 --user 10001 --read-only --cap-drop ALL \
  --security-opt no-new-privileges --pids-limit 50 -m 128m -v "$PWD":/app:ro python:3.14-slim python /app/app.py > /dev/null; sleep 2
echo "--- with locks"
thief "id -u"; thief "env | grep -c PASSWORD"; thief "echo hacked >> /app/app.py"; thief "touch /tmp/tool"
docker rm -f locked > /dev/null
```

```text [আউটপুট]
--- without locks
root
DB_PASSWORD=demo
# hacked
--- with locks
10001
0
/bin/sh: 1: cannot create /app/app.py: Permission denied
touch: cannot touch '/tmp/tool': Read-only file system
```
চোর এখনো ঢোকে, কারণ app-এর ভুলটি রয়ে গেছে, সেটিও ঠিক করতে হবে। কিন্তু সে আর root নয়, password পায় না, কিছু লিখতেও পারে না।
:::

## মিশ্র প্রশ্ন

**১. Monitoring হাতিয়ার `docker.sock` চাইছে।**

::: details উত্তর
সাবধান, মানে host-এর root। শুধু পড়ার socket proxy, বা socket ছাড়া চলে এমন হাতিয়ার। ([Security](./security-basics))
:::

**২. `ARG TOKEN` দিয়ে build, শেষে `unset`। নিরাপদ?**

::: details উত্তর
না, `docker history`-তে থাকে। `--mount=type=secret`। ([Secrets](./secrets))
:::

**৩. গতকাল scan পরিষ্কার, আজ ৩টি High। কিছুই তো বদলাইনি!**

::: details উত্তর
নতুন দুর্বলতা প্রকাশ হয়েছে। `docker build --pull` দিয়ে আবার। ([Scan](./security-scanning))
:::

**৪. Lab-এর server-এ ৩০ জন student, সবাই Docker চায়।**

::: details উত্তর
`docker` group নয়, rootless Docker বা Podman। ([Rootless](./rootless))
:::

**৫. App-এর ৮০ port লাগবে, তাই root?**

::: details উত্তর
না: `-p 80:8080`। ([Security](./security-basics))
:::
