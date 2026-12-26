# 🛠 Part 2: Project ও Revision

Network আর API একসাথে: একটি সত্যিকারের **load balancer**, যেটি আপনার computer-এ তিনটি আসল HTTP server-এর সামনে দাঁড়াবে, একটি মরলে টের পেয়ে সরিয়ে দেবে, আর client কিছুই বুঝবে না।

## Project: মামার দরজা

### ধাপ ১: তিনটি কাউন্টার

```python
import threading
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

class Quiet(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def reply(self, status, text):
        body = text.encode()
        self.send_response(status)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

def start(handler):
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_port}"

def counter(name):
    class App(Quiet):
        def do_GET(self):
            self.reply(200, f"{name} served {self.path}")
    return start(App)

apps = [counter(f"counter{n}") for n in (1, 2, 3)]
```

Port ০ মানে "যেটি ফাঁকা আছে দাও"।

### ধাপ ২: দরজা

```python
class Balancer:
    def __init__(self, urls):
        self.urls, self.next, self.lock = list(urls), 0, threading.Lock()
        self.down = set()

    def candidates(self):
        with self.lock:
            self.next += 1
            alive = [u for u in self.urls if u not in self.down]
            shift = self.next % len(alive) if alive else 0
        return alive[shift:] + alive[:shift]

    def forward(self, path):
        for url in self.candidates():
            try:
                with urllib.request.urlopen(url + path, timeout=1) as r:
                    return r.status, r.read().decode()
            except OSError:
                self.down.add(url)
        return 503, "no counter is open"

balancer = Balancer(url for _, url in apps)

class Door(Quiet):
    def do_GET(self):
        self.reply(*balancer.forward(self.path))

door, address = start(Door)

def visit(path):
    with urllib.request.urlopen(address + path) as r:
        return r.read().decode()

for n in range(4):
    print(visit(f"/tea/{n}"))
```

```text [আউটপুট]
counter2 served /tea/0
counter3 served /tea/1
counter1 served /tea/2
counter2 served /tea/3
```

### ধাপ ৩: একটি কাউন্টার মারুন

```python
apps[1][0].shutdown()
apps[1][0].server_close()

answers = [visit(f"/tea/{n}") for n in range(6)]
print(sorted({a.split()[0] for a in answers}))
print("failed requests:", sum("served" not in a for a in answers))
print("removed:", len(balancer.down))
```

```text [আউটপুট]
['counter1', 'counter3']
failed requests: 0
removed: 1
```

দুই নম্বর কাউন্টার মাঝপথে মরল, একজন ক্রেতাও ফিরে গেলেন না। কারণ `forward` ব্যর্থ হলে পরের জনকে চেষ্টা করে।

::: warning এটি GET বলেই নিরাপদ
POST হলে অন্য server-এ আবার পাঠানো মানে হয়তো দুবার অর্ডার। সেখানে আগে [idempotency key](./idempotency)। আসল load balancer-ও তাই ডিফল্টে POST আবার পাঠায় না।
:::

### ধাপ ৪: ফিরে এলে ঢোকানো

এখন মরা server চিরকাল বাইরে। একটি পাহারাদার লিখুন:

```python
def check_again():
    for url in list(balancer.down):
        try:
            urllib.request.urlopen(url + "/health", timeout=1).close()
            balancer.down.discard(url)
        except OSError:
            pass

old = apps[1][0]
class Back(Quiet):
    def do_GET(self):
        self.reply(200, f"counter2 served {self.path}")
again = ThreadingHTTPServer(("127.0.0.1", old.server_port), Back)
threading.Thread(target=again.serve_forever, daemon=True).start()

check_again()
print("removed:", len(balancer.down))
print(sorted({visit("/tea").split()[0] for _ in range(6)}))
```

```text [আউটপুট]
removed: 0
['counter1', 'counter2', 'counter3']
```

### নিজে বাড়ান

- `check_again` প্রতি ৫ সেকেন্ডে নিজে চলুক, আর পরপর দুবার ঠিক হলে তবেই ঢোকাক।
- Round robin বদলে least connections: প্রতিটি server-এ এখন কয়টি চলছে গুনুন।
- `X-Request-Id` header যোগ করুন, আর ভেতরে পাঠান।

```python
for server in (door, again, apps[0][0], apps[2][0]):
    server.shutdown()
    server.server_close()
```

## মিশ্র প্রশ্ন

**১. Live চিকিৎসকের ভিডিও call: TCP না UDP? কেন?**

::: details উত্তর
UDP (WebRTC দিয়ে)। হারানো frame আবার আনতে আনতে কথা এগিয়ে গেছে। দেরির চেয়ে একটু ঝাপসা ভালো।
:::

**২. Payment API timeout দিল। এখন?**

::: details উত্তর
একই idempotency key দিয়ে, একটু থেমে, আবার পাঠান। Key ছাড়া retry করলে দুবার কাটতে পারে, না করলে জানাই যাবে না হয়েছে কি না।
:::

**৩. Feed-এ "আরও দেখুন" চাপলে একই পোস্ট দুবার আসে। কেন?**

::: details উত্তর
Offset pagination, মাঝে নতুন পোস্ট এসেছে। Cursor ব্যবহার করুন।
:::

**৪. তিনটি app server, WebSocket chat। রিনার মেসেজ মিতু মাঝে মাঝে পায় না।**

::: details উত্তর
দুজন আলাদা server-এ connected। মাঝে pub/sub দিয়ে খবর সব server-এ পৌঁছান।
:::

**৫. Load balancer বলছে সব server মৃত, অথচ server-রা চলছে। প্রথমে কী দেখবেন?**

::: details উত্তর
Health check কী দেখে। সম্ভবত database বা বাইরের কোনো service দেখছে, আর সেটি এক মুহূর্ত ধীর হতেই সবাই একসাথে "অসুস্থ"।
:::

**৬. (Part 1 থেকে) দিনে ৩০ কোটি request, ব্যস্ত সময় ৫ গুণ, এক server ১০০০ পারে। কয়টি server?**

::: details উত্তর
গড় প্রায় ৩,৫০০, ব্যস্ত সময়ে ১৭,৫০০। ৬০% ভরলে ১৭,৫০০ ÷ ৬০০ ≈ ৩০, আর একটি বাড়তি।
:::

**৭. Mobile app-এর API-তে `price`-কে `amount` করতে চান। কীভাবে?**

::: details উত্তর
দুটোই পাঠান, নতুন app `amount` পড়ুক। পুরোনো app-এর ব্যবহার প্রায় শূন্য হলে তবেই `price` সরান।
:::

## রিভিশন

- [ ] "দেরিতে দাম আছে?" প্রশ্ন দিয়ে TCP/UDP বাছতে পারি
- [ ] HTTP/1.1, 2, 3-এর তফাত ওয়েটার দিয়ে বলতে পারি
- [ ] Idempotency key কে বানায়, কোথায় জমে, বলতে পারি
- [ ] Polling, SSE, WebSocket, webhook-এর একটি করে কাজ বলতে পারি
- [ ] Load balancer আর gateway-র তফাত বলতে পারি

সবগুলো পারলে [Part 3: Database](./choosing-database)।
