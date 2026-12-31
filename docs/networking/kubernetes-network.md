# ৬০. Kubernetes-এর network: ঠিকানা বদলায়, নাম থাকে

> **এই অধ্যায় শেষে পারবেন:** Pod, Service আর cluster-এর DNS আসলে কোন কোন চেনা জিনিস দিয়ে বানানো তা দেখাতে, "প্রতি তিনবারে একবার error" রোগটি ধরতে, আর `ping` না গেলেও Service কেন ঠিক থাকতে পারে তা বোঝাতে।
>
> **আগে জানা দরকার:** [Namespace](./namespaces), [NAT](./nat), [Load balancer](./load-balancer), [DNS](./dns-basics)

## ঘটনাটি: তিনবারে একবার

ঈদের আগে রিনার website-এর তিনটি কপি চলছে, একটি ছোট Kubernetes cluster-এ। রাতে একটি কপি মরে গেল, Kubernetes সঙ্গে সঙ্গে নতুন একটি বানাল। Dashboard সবুজ: তিনটির তিনটিই চলছে।

কিন্তু সকাল থেকে নালিশ: "মাঝে মাঝে খোলে না। Refresh দিলে খোলে।" মিতু দশবার চেষ্টা করে গুনলেন, তিন-চারবার ব্যর্থ। রাফি প্রতিটি কপিতে আলাদা করে ঢুকে দেখলেন, পুরোনো দুটি চমৎকার। নতুনটিও চলছে, শুধু এখনো নিজের database-এর তালিকা মুখস্থ করছে, আরও মিনিট দুয়েক লাগবে।

"তাহলে ওর কাছে কেউ যাচ্ছে কেন, যে এখনো তৈরি নয়?"

## সহজ উপমা: দোকানের একটি phone নম্বর

দোকানে তিনজন order নেন। তাঁদের নিজেদের mobile নম্বর আছে, কিন্তু লোক বদলায়, নম্বরও বদলায়। গ্রাহক কোনটি মুখস্থ রাখবেন?

তাই দোকানের একটি **স্থায়ী নম্বর**। সেই নম্বরে কোনো phone নেই! কোম্পানির exchange-এ শুধু লেখা: এই নম্বরে call এলে এই তিনজনের একজনকে দাও। কেউ ছুটিতে গেলে তালিকা থেকে নাম কাটা হয়, নতুন কেউ এলে যোগ হয়। গ্রাহক কিছুই টের পান না।

- তিনজনের mobile: **Pod**-এর ঠিকানা, আজ আছে কাল নেই।
- স্থায়ী নম্বর: **Service**-এর ঠিকানা।
- দোকানের নাম দিয়ে নম্বর খোঁজা: cluster-এর **DNS**।
- তালিকাটি: **endpoint**-এর তালিকা। আজকের রহস্য এখানেই।

## ল্যাবে: হাতে বানানো cluster

আসল Kubernetes চালাতে অনেক memory লাগে, আর তাতে network-এর অংশটুকু ঢাকা পড়ে যায়। তাই আমরা দুটি যন্ত্র (**node**) আর পাঁচটি ঘর (**pod**) দিয়ে শুধু network-টুকু বানিয়েছি, আসলটি যেসব জিনিস ব্যবহার করে ঠিক সেগুলো দিয়ে:

```bash
lab cluster
on client curl -s -m 2 http://10.244.2.13:8080/
ip -n n1 route | grep 10.244 | sort
```

```text [আউটপুট]
node n1 10.0.0.11: client 10.244.1.50, web1 10.244.1.11, names 10.244.1.53
node n2 10.0.0.12: web2 10.244.2.12, web3 10.244.2.13
service "shop" 10.96.0.20:80 --> web1, web2, web3 (port 8080)
hello from web3
10.244.1.11 dev web1 scope link
10.244.1.50 dev client scope link
10.244.1.53 dev names scope link
10.244.2.0/24 via 10.0.0.12 dev eth0
```

Kubernetes-এর network-এর মূল নিয়ম একটিই: **প্রতিটি pod-এর নিজের ঠিকানা, আর যেকোনো pod যেকোনো pod-কে সেই ঠিকানায় সরাসরি পায়, মাঝে NAT ছাড়াই।** `client` আছে `n1`-এ, `web3` আছে `n2`-তে, তবু সোজা কথা হলো।

কীভাবে, তা দ্বিতীয় অংশে লেখা, আর এটি [Part ৬-এর](./routing-basics) সাধারণ routing-এর খাতা: নিজের pod-দের জন্য তাদের তারের মাথা, আর `n2`-এর pod-দের পুরো পাড়া (`10.244.2.0/24`) `10.0.0.12`-এর হাতে। এই খাতা লেখার কাজ যে program-এর, তার নাম **CNI plugin** (Calico, Cilium, Flannel ইত্যাদি)। Node-রা একই ঘরে থাকলে সোজা পথ লেখে, যেমন এখানে। না থাকলে [VXLAN](./vxlan)-এর খাম।

## Service: যে ঠিকানায় কেউ নেই

`shop`-এর স্থায়ী ঠিকানা `10.96.0.20`:

```bash
for i in $(seq 90); do on client curl -s -m 2 http://10.96.0.20/; done | sort | uniq -c
on client ping -c 1 -W 1 10.96.0.20 | grep -o "[0-9]* received"
for n in n1 n2; do ip -n $n addr | grep -c 10.96.0.20; done | xargs
```

```text [নমুনা আউটপুট]
     38 hello from web1
     23 hello from web2
     29 hello from web3
0 received
0 0
```

নব্বইটি চাওয়া তিনজনের মধ্যে মোটামুটি ভাগ হলো। অথচ `ping` যায় না, আর কোনো node-এর কোনো card-এ এই ঠিকানা **নেই**। কারও ঠিকানা নয়, তবু চলে। জাদুটি দেখুন:

```bash
on n1 nft list chain ip svc_shop pick | grep dnat
on n1 nft list chain ip svc_shop from_pods | grep jump
```

```text [আউটপুট]
                meta l4proto { tcp, udp } dnat ip to numgen random mod 3 map { 0 : 10.244.1.11 . 8080, 1 : 10.244.2.12 . 8080, 2 : 10.244.2.13 . 8080 }
                ip daddr 10.96.0.20 meta l4proto { tcp, udp } th dport 80 jump pick
```

একটি [DNAT](./port-forwarding) নিয়ম, ব্যস। "`10.96.0.20`-এর ৮০-তে কেউ গেলে, ০ থেকে ২-এর মধ্যে একটি সংখ্যা বাছো, আর গন্তব্য বদলে সেই জনেরটি বসাও।" এই নিয়ম লেখে **kube-proxy**, প্রতিটি node-এ একই কপি। মাঝে কোনো load balancer যন্ত্র নেই, যে node থেকে চাওয়া বেরোয়, সেখানেই সিদ্ধান্ত হয়ে যায়। চিঠিটি দুই জায়গায় ধরলে বদলটি চোখে পড়ে:

```bash
service shop 10.96.0.20:80 10.244.2.13:8080
spy n1 client "tcp[tcpflags] == tcp-syn" on client curl -s -o /dev/null http://10.96.0.20/ | grep "^IP" | cut -d' ' -f2-4
spy web3 eth0 "tcp[tcpflags] == tcp-syn" on client curl -s -o /dev/null http://10.96.0.20/ | grep "^IP" | cut -d' ' -f2-4
service shop 10.96.0.20:80 10.244.1.11:8080 10.244.2.12:8080 10.244.2.13:8080
```

```text [নমুনা আউটপুট]
10.244.1.50.34112 > 10.96.0.20.80:
10.244.1.50.34118 > 10.244.2.13.8080:
```

`client` ডেকেছে `10.96.0.20`-কে, `web3` পেয়েছে নিজের নামে। প্রেরকের ঠিকানা বদলায়নি।

আর `ping` কেন যায় না? নিয়মটি লেখা port ৮০-র জন্য। `ping`-এর port নেই, তাই কোনো নিয়মে মেলে না। **Service-কে ping দিয়ে পরীক্ষা করবেন না**, port ধরে `curl` বা `nc`। (কিছু ব্যবস্থায় ping যায়ও, কিন্তু তাতেও প্রমাণ হয় না যে সেবাটি চলছে।)

::: details kube-proxy কোন ভাষায় লেখে?
Linux-এ এখনো স্বাভাবিক পছন্দ `iptables`, নতুন পথ `nftables` (আমাদের ল্যাবের ভাষা), আর Kubernetes-এর দলিল বলছে ভবিষ্যতে সেটিই স্বাভাবিক হবে। তৃতীয়টি, `ipvs`, ১.৩৫ সংস্করণ থেকে বিদায়ের পথে, নতুন কিছু তার উপর বানাবেন না। Cilium-এর মতো কিছু CNI kube-proxy ছাড়াই [eBPF](./ebpf) দিয়ে একই কাজ করে।
:::

## নাম, আর পাঁচটি ফোঁটার গল্প

ঠিকানা `10.96.0.20`-ও কেউ মুখস্থ করে না। Program-এ লেখা থাকে `http://shop`:

```bash
on client curl -s -m 2 http://shop/ | cut -d' ' -f1,2
on client cat /etc/resolv.conf
```

```text [আউটপুট]
hello from
search default.svc.cluster.local svc.cluster.local cluster.local
nameserver 10.96.0.10
options ndots:5
```

`shop`-এর পুরো নাম `shop.default.svc.cluster.local`: নাম, তারপর namespace (Kubernetes-এর নিজের "বিভাগ", আগের অধ্যায়ের network namespace নয়, একই শব্দের দুই মানে), তারপর `svc`, তারপর cluster। `search` লাইনটি বলে, ছোট নাম পেলে পেছনে কী কী জুড়ে চেষ্টা করতে হবে।

`ndots:5` শুনতে নিরীহ। মানে: "নামে পাঁচটির কম ফোঁটা থাকলে আগে পেছনে জুড়ে জুড়ে দেখো, তারপর নামটি যেমন আছে তেমন।" বাইরের একটি নামে তাহলে কী হয়?

```bash
: > /var/log/cluster-dns.log
on client getent ahostsv4 api.bkash.example | head -n 1 | cut -d' ' -f1
grep query /var/log/cluster-dns.log | grep -o "query.* from" | cut -d' ' -f1,2
```

```text [আউটপুট]
198.51.100.90
query[A] api.bkash.example.default.svc.cluster.local
query[A] api.bkash.example.svc.cluster.local
query[A] api.bkash.example.cluster.local
query[A] api.bkash.example
```

একটি নাম, **চারটি** প্রশ্ন, তিনটি বৃথা। (আর IPv6-ও জিজ্ঞেস করলে দ্বিগুণ।) প্রতি সেকেন্ডে হাজারবার bKash-কে ডাকা program-এ DNS-ই তখন সবচেয়ে ব্যস্ত সেবা। ওষুধ সহজ: বাইরের নামের শেষে একটি ফোঁটা, `api.bkash.example.`, মানে "এটিই পুরো নাম, কিছু জুড়ো না":

```bash
: > /var/log/cluster-dns.log
on client getent ahostsv4 api.bkash.example. | head -n 1 | cut -d' ' -f1
grep -c query /var/log/cluster-dns.log
```

```text [আউটপুট]
198.51.100.90
1
```

(কিছু website শেষের ফোঁটা দেখে বিরক্ত হয়, তখন pod-এর সেটিং-এ `ndots` কমানোই ভালো।)

## রহস্যের সমাধান: তালিকায় যে তৈরি নয়

রাতের ঘটনাটি আবার। `web2` মরল, তার ঠিকানাও গেল:

```bash
gone web2
for i in $(seq 30); do on client curl -s -m 1 http://10.96.0.20/ || echo "failed"; done | sort | uniq -c
```

```text [নমুনা আউটপুট]
     11 failed
     12 hello from web1
      7 hello from web3
```

প্রায় এক তৃতীয়াংশ ব্যর্থ, আর সংখ্যাটিই সাক্ষী: তিনজনের একজন নেই, অথচ নিয়মে তার নাম আছে। **ভুলের হার যদি ১/৩, ১/৪, ১/৫-এর মতো পরিষ্কার ভগ্নাংশ হয়, একটি কপি খারাপ।**

আসল Kubernetes মরা pod-এর নাম কয়েক সেকেন্ডেই কাটে। রাফির বেলায় নতুন pod-টির নাম তালিকায় **উঠে গিয়েছিল** তৈরি হওয়ার আগেই। কারণ Kubernetes-কে কেউ বলেনি "তৈরি" কীভাবে চিনতে হয়। বলে না দিলে সে ধরে নেয়, program চালু মানেই তৈরি।

তালিকা রাখার কাজটি আমরা নিজেরা লিখি। Pod-দের তালিকা নাও, প্রত্যেকের দরজায় টোকা দাও, যারা সাড়া দেয় শুধু তাদের নাম লেখো:

```python [endpoints.py]
import subprocess
import sys
import urllib.request

def ready(address):
    try:
        return urllib.request.urlopen(f"http://{address}:8080/", timeout=0.5).status == 200
    except OSError:
        return False

good = [p for p in sys.argv[1:] if ready(p)]
print("ready:", *good)
targets = " ".join(p + ":8080" for p in good)
subprocess.run(["bash", "-c", f". /etc/lab/lab.sh; service shop 10.96.0.20:80 {targets}"])
```

```bash
pod n2 web4 10.244.2.14; sleep 2
on n1 python3 endpoints.py 10.244.1.11 10.244.2.12 10.244.2.13 10.244.2.14
for i in $(seq 30); do on client curl -s -m 1 http://10.96.0.20/ || echo "failed"; done | sort | uniq -c | sed 's/^ *[0-9]* //'
```

```text [আউটপুট]
ready: 10.244.1.11 10.244.2.13 10.244.2.14
hello from web1
hello from web3
hello from web4
```

মরা `.12` বাদ, নতুন `web4` যোগ, আর একটিও ব্যর্থ নয়। `client` কিছুই জানে না। এই ছোট program-টি প্রতি কয়েক সেকেন্ডে চালালে সেটিই Kubernetes-এর দুটি অংশের কাজ: টোকা দেওয়া (**readiness probe**, kubelet), আর তালিকা লেখা (endpoint controller)। রাফির ওষুধ তাই pod-এর বর্ণনায় চারটি লাইন:

```yaml [চালাবেন না]
readinessProbe:
  httpGet: { path: /ready, port: 8080 }
  periodSeconds: 5
  failureThreshold: 2
```

`/ready` তখনই "হ্যাঁ" বলবে, যখন তালিকা মুখস্থ শেষ। এর ভাই **liveness probe** আলাদা জিনিস: সেটি ব্যর্থ হলে pod-কে **মেরে** নতুন করে চালানো হয়। তৈরি হতে সময় লাগা pod-এ ভুল করে liveness দিলে সে কোনো দিন তৈরিই হতে পারে না, প্রতিবার মাঝপথে মারা যায়।

যাওয়ার বেলাতেও ফাঁক আছে। Pod বন্ধ হওয়ার খবর সব node-এর নিয়মে পৌঁছাতে এক-দুই সেকেন্ড লাগে। তাই program-কে "থামো" (SIGTERM) শুনেই মরা উচিত নয়: কয়েক সেকেন্ড আরও চাওয়া নিয়ে, হাতের কাজ শেষ করে, তারপর।

## বাইরে থেকে ভেতরে, আর ঘরে ঘরে দেয়াল

`10.96.…` বা `10.244.…` cluster-এর বাইরে কেউ চেনে না। বাইরের মানুষের জন্য:

| যা লেখেন | যা হয় |
|---|---|
| `NodePort` | প্রতিটি node-এর একই উঁচু port (৩০০০০-এর ঘরে) থেকে Service-এ DNAT |
| `LoadBalancer` | cloud একটি আসল [load balancer](./load-balancer) ভাড়া দেয়, সে node বা pod-এ পাঠায় |
| Ingress বা Gateway | একজন [reverse proxy](./reverse-proxy), নাম আর path দেখে অনেক Service-এ ভাগ করে |

আর ভেতরে? শুরুতে **সব pod সব pod-কে পায়**। Website-এর একটি pod দখল হলে সে সোজা database-এ টোকা দিতে পারে, [দুর্গের](./zero-trust) সেই গল্প। দেয়ালের নাম **NetworkPolicy**: "database-এর pod-এ শুধু order-এর pod থেকে।" দুটি ফাঁদ মনে রাখুন। এক, policy মানার কাজ CNI plugin-এর, আর সবাই সেটি পারে না। তখন policy লেখা থাকে, error নেই, আর কিছুই আটকায় না। দুই, বেরোনোর দিকে নিষেধ দিলে DNS-এর (port ৫৩, UDP আর TCP) অনুমতি লিখতে লোকে ভোলেন, আর তখন "সব ভেঙে গেছে"।

## বলুন তো, কী হবে?

১. Service-এর তালিকা একেবারে ফাঁকা, কোনো pod তৈরি নয়। `curl http://shop` কী বলবে, DNS না connection-এর error?

::: details উত্তর
Connection-এর। নাম ঠিকই `10.96.0.20` দেবে, কারণ Service আছে। কিন্তু পেছনে কেউ নেই। তাই প্রথম command `kubectl get endpointslices`: তালিকা ফাঁকা হলে দেখুন readiness, আর Service-এর `selector` pod-এর গায়ের label-এর সাথে হুবহু মেলে কি না। বানানের ভুল এখানেই বেশি।
:::

২. `client` একটি লম্বা connection খুলে রেখেছে, আর Service-এ চতুর্থ একটি pod যোগ হলো। তার ভাগে কাজ আসবে?

::: details উত্তর
পুরোনো connection থেকে নয়। বাছাই হয় connection খোলার সময়, একবার, তারপর [conntrack-এর খাতায়](./firewall) লেখা থাকে। HTTP/2 বা gRPC-তে একটি connection-এই সব যায়, তাই নতুন pod বসে থাকে। ওষুধ [Load balancer-এর অধ্যায়ে](./load-balancer): layer 7-এ ভাগ করা।
:::

## সাধারণ ভুল

১. **Pod-এর ঠিকানা কোথাও লিখে রাখা।** Config-এ, firewall-এ, খাতায়। কাল সেটি অন্য কারও হতে পারে।

২. **"Running" দেখে "তৈরি" ভাবা।** `kubectl get pods`-এ `READY` ঘরটি পড়ুন, `STATUS` নয়। `0/1 Running` মানে চলছে কিন্তু কাজ পাবে না।

৩. **Pod-এর পাড়া অফিসের পাড়ার সাথে মিলিয়ে ফেলা।** `10.244.0.0/16` অফিসেও থাকলে VPN দিয়ে আসা মানুষের উত্তর pod-এর দিকে চলে যাবে। Cluster বানানোর **আগে** ঠিক করুন, পরে বদলানো প্রায় নতুন করে বানানো।

## পাঁচ লাইনে সারাংশ

- প্রতিটি pod-এর নিজের ঠিকানা, সবাই সবাইকে NAT ছাড়া পায়; পথ লেখে CNI।
- Service-এর ঠিকানা কারও নয়; প্রতিটি node-এ একটি DNAT নিয়ম।
- `ndots:5`-এর কারণে বাইরের এক নামে চারটি প্রশ্ন; শেষে ফোঁটা দিলে একটি।
- পরিষ্কার ভগ্নাংশে ব্যর্থতা মানে তালিকার একজন খারাপ।
- Readiness ঠিক করে কে কাজ পাবে, liveness ঠিক করে কে মরবে।

## নিজেকে যাচাই করুন

১. একই node-এর দুটি pod-এর মাঝে চলে, ভিন্ন node-এ চলে না। Service-এর দোষ?

::: details উত্তর
না, Service-এর নিয়ম দুই ক্ষেত্রেই একই। Node থেকে node-এর পথ দেখুন: routing-এর খাতায় ওপারের pod-দের পাড়া আছে কি না, VXLAN হলে UDP ৪৭৮৯ খোলা কি না, আর বড় চিঠি যায় কি না (MTU)।
:::

২. রোগ ধরার ক্রমটি বলুন: নাম থেকে শুরু করে pod পর্যন্ত।

::: details উত্তর
(১) নাম: `getent hosts shop`। (২) Service-এর তালিকা ফাঁকা কি না। (৩) সরাসরি pod-এর ঠিকানায় `curl`। তিন নম্বর চলে, কিন্তু Service-এর ঠিকানায় চলে না: নিয়ম বা port-এর মিল (`port` আর `targetPort`)। তিন নম্বরই চলে না: pod, পথ বা policy।
:::

## হাতে-কলমে

`fraction.py` লিখুন: একটি ঠিকানায় ৬০ বার চেষ্টা করে ব্যর্থতার হার মাপবে, আর বলবে "মনে হয় N-এর মধ্যে ১ জন খারাপ"।

::: details সমাধান
```python [fraction.py]
import sys
import urllib.request

address, tries = sys.argv[1], 60
bad = 0
for _ in range(tries):
    try:
        urllib.request.urlopen(address, timeout=0.3).read()
    except OSError:
        bad += 1
if bad == 0:
    print("no failures")
else:
    copies = min(range(1, 11), key=lambda n: abs(bad / tries - 1 / n))
    print(f"{bad} of {tries} failed: it looks like 1 bad copy in {copies}" if copies > 1 else "everything fails: not one copy, look at the service itself")
```

```bash
on client python3 fraction.py http://10.96.0.20/
service shop 10.96.0.20:80 10.244.1.11:8080 10.244.2.99:8080
on client python3 fraction.py http://10.96.0.20/ | grep -o "it looks.*"
service shop 10.96.0.20:80 10.244.2.99:8080
on client python3 fraction.py http://10.96.0.20/
```

```text [নমুনা আউটপুট]
no failures
it looks like 1 bad copy in 2
everything fails: not one copy, look at the service itself
```

৬০ বারে এটি আন্দাজ, প্রমাণ নয়: ১/৩ আর ১/৪-এর তফাত বুঝতে আরও বেশিবার লাগে। কিন্তু "কোথায় খুঁজব" প্রশ্নের জন্য যথেষ্ট।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Service-এর ঠিকানা কোন card-এ থাকে?
- `client` থেকে `web3`: চিঠির গন্তব্য কোথায়, কখন বদলায়?
- একটি বাইরের নামে চারটি প্রশ্ন কেন?
- Readiness না থাকলে নতুন pod-এর প্রথম দুই মিনিটে কী হয়?

---

**পরের অধ্যায়:** [VPC: ভাড়া বাড়ির নকশা](./vpc)
