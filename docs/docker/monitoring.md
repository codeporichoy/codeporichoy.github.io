# ৩৬. Monitoring: সমস্যা আগে জানা

> **এই অধ্যায় শেষে পারবেন:** Prometheus, Grafana ও cAdvisor দিয়ে container-এর স্বাস্থ্য দেখতে, আর ঠিক সময়ে খবর পেতে।
>
> **আগে জানা দরকার:** [CPU ও Memory](./resource-management), [Logs](./container-logs)

## গল্প দিয়ে শুরু

গ্রাহক ফোন করে বলল, "আপনাদের site তো সকাল থেকে বন্ধ।" এর চেয়ে লজ্জার কিছু নেই। গাড়িতে তেলের কাঁটা থাকে, যাতে মাঝরাস্তায় থামার **আগেই** জানেন। Server-এর কাঁটাগুলো বসানোই monitoring।

## সহজ করে ভাবুন: ডাক্তার, খাতা, পর্দা, ফোন

```mermaid
graph LR
    A["আপনার app<br/>/metrics"] --> P["Prometheus<br/>প্রতি ১৫ সেকেন্ডে লিখে রাখে"]
    C["cAdvisor<br/>container-এর হিসাব"] --> P
    N["node-exporter<br/>server-এর হিসাব"] --> P
    P --> G["Grafana<br/>ছবি"]
    P --> AL["Alertmanager<br/>ফোন, Slack"]
```

Prometheus নিজেই গিয়ে জিজ্ঞেস করে (**pull**)। App শুধু `/metrics` পাতায় সংখ্যাগুলো লিখে রাখে।

## টার্মিনালে দেখি

### ১. App-এর কাঁটা

```bash
mkdir watch && cd watch
cat > app.py <<'END'
from flask import Flask
from prometheus_client import Counter, Histogram, make_wsgi_app
from werkzeug.middleware.dispatcher import DispatcherMiddleware

app = Flask(__name__)
orders = Counter("shop_orders_total", "Orders placed", ["status"])
seconds = Histogram("shop_order_seconds", "Time to place an order")

@app.get("/order/<int:amount>")
def order(amount):
    with seconds.time():
        ok = amount > 0
        orders.labels("ok" if ok else "failed").inc()
        return ("done\n", 200) if ok else ("bad amount\n", 400)

app.wsgi_app = DispatcherMiddleware(app.wsgi_app, {"/metrics": make_wsgi_app()})
END
printf 'FROM python:3.14-slim\nRUN pip install -q --no-cache-dir flask==3.1.2 prometheus-client==0.23.1\nWORKDIR /app\nCOPY app.py .\nUSER nobody\nCMD ["flask", "run", "--host", "0.0.0.0"]\n' > Dockerfile

cat > prometheus.yml <<'END'
global:
  scrape_interval: 1s
  evaluation_interval: 1s
rule_files: [rules.yml]
scrape_configs:
  - job_name: shop
    static_configs: [{ targets: ["shop:5000"] }]
  - job_name: containers
    static_configs: [{ targets: ["cadvisor:8080"] }]
END
cat > rules.yml <<'END'
groups:
  - name: shop
    rules:
      - alert: ShopDown
        expr: up{job="shop"} == 0
        for: 3s
        annotations: { summary: "The shop does not answer" }
END
cat > compose.yaml <<'END'
services:
  shop:
    build: .
    ports: ["127.0.0.1:5000:5000"]
  prometheus:
    image: prom/prometheus:v3.17.0
    ports: ["127.0.0.1:9090:9090"]
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - ./rules.yml:/etc/prometheus/rules.yml:ro
      - metrics:/prometheus
  cadvisor:
    image: ghcr.io/google/cadvisor:v0.61.1
    volumes:
      - /:/rootfs:ro
      - /var/run:/var/run:ro
      - /sys:/sys:ro
      - /var/lib/docker/:/var/lib/docker:ro
volumes:
  metrics:
END
docker compose up -d
until curl -sf localhost:5000/order/5; do sleep 0.5; done
for n in 1 2 3; do curl -s localhost:5000/order/$n > /dev/null; done; curl -s localhost:5000/order/0
curl -s localhost:5000/metrics | grep "^shop_orders_total"
```

```text [আউটপুট]
done
bad amount
shop_orders_total{status="ok"} 4.0
shop_orders_total{status="failed"} 1.0
```

(১ সেকেন্ডের দুটি `interval` শুধু দেখানোর জন্য, আসলে ১৫ থেকে ৩০। `evaluation_interval` না লিখলে alert মেলানো হয় মিনিটে একবার।)

### ২. Prometheus-কে প্রশ্ন

```bash
sleep 8
ask() { curl -s localhost:9090/api/v1/query --data-urlencode "query=$1" | jq -r '.data.result[] | "\(.metric | del(.__name__, .instance) | tostring) = \(.value[1])"'; }
ask 'sum by (status) (shop_orders_total)'
ask 'up{job="shop"}'
ask 'count(container_memory_usage_bytes) > bool 0'
```

```text [আউটপুট]
{"status":"ok"} = 4
{"status":"failed"} = 1
{"job":"shop"} = 1
{} = 1
```

রোজকার কয়েকটি প্রশ্ন (PromQL):

| জানতে চাই | প্রশ্ন |
| --- | --- |
| প্রতি সেকেন্ডে order | `rate(shop_orders_total[5m])` |
| ব্যর্থতার হার | `rate(shop_orders_total{status="failed"}[5m]) / rate(shop_orders_total[5m])` (status বাদ দিয়ে যোগ করতে `sum()`) |
| ৯৫% কত দ্রুত | `histogram_quantile(0.95, rate(shop_order_seconds_bucket[5m]))` |
| Container-এর CPU | `rate(container_cpu_usage_seconds_total{name="web"}[5m])` |

### ৩. Alert: ফোন বাজা

```bash
docker compose stop shop
alerts() { curl -s localhost:9090/api/v1/alerts | jq -r '.data.alerts[] | "\(.labels.alertname): \(.state), \(.annotations.summary)"'; }
until alerts | grep pending; do sleep 0.3; done
until alerts | grep firing; do sleep 0.3; done
docker compose start shop
until [ -z "$(alerts)" ]; do sleep 0.3; done; echo "quiet again"
```

```text [আউটপুট]
ShopDown: pending, The shop does not answer
ShopDown: firing, The shop does not answer
quiet again
```

আগে `pending` (সন্দেহ), `for`-এর সময়টুকু টানা চললে তবেই `firing`। তাই এক মুহূর্তের হেঁচকিতে ঘুম ভাঙাবে না। ফোন, Slack বা email-এ পাঠায় **Alertmanager**।

### ৪. Grafana: ছবি

```yaml
  grafana:
    image: grafana/grafana:13.4.1
    ports: ["127.0.0.1:3000:3000"]
    environment:
      GF_SECURITY_ADMIN_PASSWORD__FILE: /run/secrets/grafana_password
    secrets: [grafana_password]
    volumes: ["grafana:/var/lib/grafana"]
```

`localhost:3000` → Data source: Prometheus, `http://prometheus:9090` (নাম ধরে!) → Dashboards → Import, grafana.com থেকে তৈরি dashboard।

### ৫. কোন চারটি কাঁটা আগে

1. **Latency:** কত সময় লাগছে
2. **Traffic:** কত অনুরোধ
3. **Errors:** কত শতাংশ ব্যর্থ
4. **Saturation:** কতটা ভরা (memory, disk, connection)

আর একটি **বাইরের** পরীক্ষক (Uptime Kuma অন্য server-এ, বা কোনো সেবা)। Server নিজে মরলে ভেতরের monitoring-ও মরে!

## বলুন তো, `up` কত দেখাবে?

App চলছে, কিন্তু `/metrics` পাতা ৫০০ error দেয়। `up{job="shop"}`?

::: details উত্তর দেখুন
`0`। `up` মানে Prometheus সফলভাবে সংখ্যা আনতে পেরেছে কি না, app বেঁচে আছে কি না তা নয়। তাই alert পেলে আগে নিজে app খুলে দেখুন।
:::

## সাধারণ ভুল

**১. সবকিছুতে alert।** রোজ ৫০টি বার্তা, কেউ পড়ে না। শুধু যাতে **এখনই** কিছু করতে হবে।

**২. Prometheus, Grafana internet-এ খোলা।** ভেতরের সব নাম ও সংখ্যা প্রকাশ। `127.0.0.1` + VPN বা password।

**৩. Label-এ user id।** লাখো আলাদা সারি হয়, Prometheus-এর memory শেষ। Label-এ শুধু অল্প কয়েক রকম মান।

## পাঁচ লাইনে সারাংশ

1. Prometheus নিজে গিয়ে সংখ্যা আনে।
2. cAdvisor container-এর, node-exporter server-এর।
3. চার কাঁটা: latency, traffic, errors, saturation।
4. Alert শুধু যাতে এখনই কিছু করতে হবে।
5. বাইরের একজন পরীক্ষকও চাই।

## নিজেকে যাচাই করুন

**১. Log আর metric-এর পার্থক্য?**

::: details উত্তর
Metric বলে **কিছু একটা হচ্ছে** (সংখ্যা, সস্তা), log বলে **কী হয়েছে** (বিস্তারিত)। আগে metric দেখে সময় বের করুন, তারপর সেই সময়ের log।
:::

**২. ছোট project-এ এত কিছু লাগে?**

::: details উত্তর
না। Uptime Kuma আর `docker stats` দিয়ে শুরু, বড় হলে Prometheus।
:::

## হাতে-কলমে

Prometheus-কে জিজ্ঞেস করুন: গত এক মিনিটে মোট কত অনুরোধ ব্যর্থ হয়েছে, আরও তিনটি ব্যর্থ order দেওয়ার পরে।

::: details সমাধান
```bash
for n in 1 2 3; do curl -s localhost:5000/order/0 > /dev/null; done; sleep 3
curl -s localhost:5000/metrics | grep '^shop_orders_total.*failed'
ask 'increase(shop_orders_total{status="failed"}[1m]) > bool 0' | grep -o "= 1"
docker compose down -v
```

```text [আউটপুট]
shop_orders_total{status="failed"} 3.0
= 1
```
App মাঝে restart হয়েছে, তাই counter আবার শূন্য থেকে শুরু। `increase()` ও `rate()` সেটি নিজেই সামলায়।
:::

## রিভিশন

- চারটি কাঁটা কী কী?
- `for: 5m` কেন?
- Metric আর log কোনটি আগে দেখবেন?
