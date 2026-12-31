# Networking: গল্পে গল্পে শেখা 🌐

শুক্রবার দুপুর, রিনার দোকান ভর্তি, আর রান্নাঘরে অর্ডার পৌঁছাচ্ছে না। সবাই বলছেন "নেট নেই"। এই বই সেই তিনটি শব্দের পেছনের গল্প: দুটি কম্পিউটারের মাঝের একটি তার থেকে শুরু করে, শেষে এমন জায়গা পর্যন্ত, যেখানে এক দেশের একটি ভুল লাইনে আরেক দেশের internet বন্ধ হয়ে যায়।

প্রতিটি অধ্যায় একটি **বাস্তব ঘটনা** দিয়ে শুরু: কেউ নালিশ করলেন, কেউ ভুল জায়গায় খুঁজলেন, আর শেষে প্রমাণ দিয়ে কারণটি ধরা হলো। মাঝখানে যা যা জানা দরকার, সব ধীরে ধীরে, কোনো কিছু "আগে থেকে জানেন" ধরে না নিয়ে।

---

## 📖 আপনার অগ্রগতি

<BookProgress section="/networking/" />

প্রতিটি অধ্যায়ের শেষে "অধ্যায়টি পড়া শেষ" বোতামে চাপ দিন। ১, ৭ ও ৩০ দিন পরে এখানেই রিভিশনের কথা মনে করিয়ে দেওয়া হবে। হিসাবটি শুধু আপনার এই ব্রাউজারে জমা থাকে।

## 🗺️ সূচিপত্র

বইটি নয়টি Part-এ, আর **পুরোটাই পড়ার জন্য তৈরি**। তালিকাটি নিচে, যেন পুরো পথটি চোখের সামনে থাকে।

| Part | কী শিখবেন | অবস্থা |
| --- | --- | --- |
| [Part 1: প্রথম network](./basics) | Packet, একটি click-এর যাত্রা, OSI, খামের ভেতর খাম, তার ও Wi-Fi, MAC ও ARP, IPv4, তদন্তের কমান্ড | ✅ তৈরি |
| [Part 2: ঠিকানার হিসাব](./subnetting) | Subnetting হাতে-কলমে, VLSM ও শাখার ঠিকানার খাতা, DHCP, NAT, port forwarding, IPv6 | ✅ তৈরি |
| [Part 3: ভরসার আলাপ](./ports) | Port, UDP, TCP-র handshake, হারানো packet, গতি নিয়ন্ত্রণ, `TIME_WAIT`, socket code, QUIC | ✅ তৈরি |
| [Part 4: নাম ও web](./dns-basics) | DNS-এর পুরো পথ ও TTL, HTTP ও HTTP/2, TLS ও certificate, reverse proxy, load balancer, cache, CDN | ✅ তৈরি |
| [Part 5: অফিসের ভেতর](./switching) | Switch, VLAN ও তার মাঝের পাহারা, STP, জোড়া তার, Wi-Fi-র বাতাস ও roaming | ✅ তৈরি |
| [Part 6: দূরের পথ](./routing-basics) | Routing, দুটি internet লাইন, বাড়তি রাউটার (VRRP), RIP, OSPF, BGP ও ঠিকানা চুরি, internet আসলে কীভাবে জোড়া | ✅ তৈরি |
| [Part 7: নিরাপত্তা](./acls) | ACL, firewall, DMZ, ARP-এর মিথ্যা, খোলা দরজা ও password, DDoS, VPN, zero trust | ✅ তৈরি |
| [Part 8: Linux, cloud ও বড় system](./namespaces) | Namespace, Docker ও Kubernetes-এর network, VXLAN, VPC, QoS, গতির হিসাব, monitoring, eBPF | ✅ তৈরি |
| [Part 9: Project ও Interview](./own-router) | নিজের লেখা রাউটার, দোকানের আসল রাউটার, নিজের DNS server, একটি কোম্পানির পুরো network, interview | ✅ তৈরি |

**কোথা থেকে শুরু করবেন?**

- **একদম নতুন:** [অধ্যায় ১](./basics) থেকে ক্রমে, দিনে একটি। প্রতিটি পড়তে আর হাতে চালাতে এক ঘণ্টার মতো রাখুন।
- **Programmer, network সব সময় ঝাপসা লাগে:** [একটি click-এর যাত্রা](./one-click), তারপর [খামের ভেতর খাম](./tcp-ip-model), তারপর পুরো [Part 3](./ports) আর [Part 4](./dns-basics)।
- **নিজের website চালান:** সোজা [Part 4](./dns-basics): নাম, certificate, proxy, CDN।
- **দোকান বা অফিসের network দেখেন:** [OSI model](./osi-model)-এর পাঁচটি দোকান, [তার ও Wi-Fi](./cables), [তদন্তের যন্ত্রপাতি](./commands), তারপর [DHCP](./dhcp-basics), [port forwarding](./port-forwarding) আর পুরো [Part 5](./switching)। দুটি লাইন বা কয়েকটি শাখা থাকলে সাথে [অধ্যায় ৪০ থেকে ৪৪](./routing-basics)।
- **নিরাপত্তার জন্য এসেছেন:** আগে [subnetting](./subnetting), [port](./ports) আর [handshake](./tcp-handshake), তারপর পুরো [Part 7](./acls)।
- **Docker, Kubernetes বা cloud চালান:** [NAT](./nat), [port forwarding](./port-forwarding) আর [firewall](./firewall) ঝালিয়ে নিয়ে সোজা [Part 8](./namespaces)।
- **সামনে interview:** [এক প্রশ্ন, পাঁচ গভীরতা](./interview-questions), তারপর রোজ একটি `lab mystery` ([কীভাবে](./interview-table))।
- **আগে শিখেছেন, যাচাই করতে চান:** সোজা [ছয়টি বিকল দোকান](./part1-review), তারপর [আরও ছয়টি](./part2-review), তারপর [বিকল আলাপগুলো](./part3-review), [বিকল দরজাগুলো](./part4-review), [বিকল অফিসগুলো](./part5-review), [হারানো পথগুলো](./part6-review), [ভাঙা পাহারাগুলো](./part7-review), [আধুনিক ধাঁধাগুলো](./part8-review) আর [কোম্পানির ছয় রাত](./part9-review)। যেটিতে আটকাবেন, সেই অধ্যায়টি পড়ুন।

## 🧠 প্রতিটি অধ্যায় যেভাবে সাজানো

ঘটনা → সহজ উপমা → ল্যাবে নিজের হাতে → প্রতিটি আউটপুটের মানে → রহস্যের সমাধান → "বলুন তো" → সাধারণ ভুল → সারাংশ → যাচাই → হাতে-কলমে → রিভিশন।

উত্তরগুলো ভাঁজ করা। **আগে নিজে বলুন**, তারপর খুলুন।

## 💻 অনুশীলনের ল্যাব

Network শিখতে দশটি কম্পিউটার লাগে না। লাগে শুধু **Docker** ([বসানো দেখুন](/docker/installation))। একটি container-এর ভেতরে আমরা পুরো একটি দোকান বানাই: কাউন্টার, রান্নাঘর, switch, রাউটার, ISP আর দূরের একটি website। প্রতিটি "যন্ত্র" আসলে Linux-এর একটি আলাদা network ঘর, তাই কমান্ডগুলো আসল server-এ যা, এখানেও তাই। যত খুশি ভাঙুন, আপনার আসল network-এ আঁচ লাগবে না।

একবার বানিয়ে নিন:

```bash
mkdir netlab && cd netlab
curl -O https://codeporichoy.github.io/networking/Dockerfile
curl -O https://codeporichoy.github.io/networking/lab.sh
docker build -t netlab .
```

(আগের কোনো Part-এর সময় ল্যাবটি বানিয়ে থাকলে নতুন Part শুরুর আগে শেষ তিন লাইন `netlab` folder-এ আরেকবার চালান। নতুন দোকান আর কমান্ডগুলো তাতে যোগ হয়।)

তারপর প্রতিবার ঢুকুন এভাবে:

```bash
docker run -it --rm --name netlab --hostname lab \
  --cap-add NET_ADMIN --cap-add SYS_ADMIN \
  --security-opt apparmor=unconfined --security-opt systempaths=unconfined \
  netlab
```

ভেতরে এই কয়টি শব্দ মনে রাখলেই হবে:

| কমান্ড | কাজ |
| --- | --- |
| `lab shop` | পুরোনো সব মুছে নতুন দোকান বানায় (`lab two` শুধু দুটি যন্ত্র) |
| `on counter ping 192.168.1.1` | কাউন্টারের কম্পিউটারে বসে কমান্ডটি চালায় |
| `spy counter eth0 "icmp" on counter ping -c 1 192.168.1.1` | কাজটি চালায়, আর তারে কী গেল তা দেখায় |
| `timed counter eth0 "tcp port 80" on counter curl ...` | `spy`-এর মতোই, সাথে ঘড়ি আর যন্ত্রের নাম (Part 3 থেকে) |
| `dhcp counter` | কাউন্টার ঘরে ঢুকে ঠিকানা চায়, যেমন phone করে (Part 2 থেকে) |
| `front site.conf` | `web`-এ এই নিয়মে nginx চালায় বা নতুন নিয়ম পড়ায় (Part 4 থেকে) |
| `access ground counter 10`, `trunk ground upper 10 30` | switch-এর একটি port-কে একটি ঘরে দেয়, বা কয়েকটি ঘর পার হতে দেয় (Part 5 থেকে) |
| `doors ground` | switch-এর কোন port খোলা, কোনটি ঘুমিয়ে (Part 5 থেকে) |
| `way counter 10.47.1.10` | পথে কোন কোন রাউটার পড়ে, এক লাইনে (Part 6 থেকে) |
| `ask dhaka "show ip route"`, `tell dhaka "..."` | রাউটারের routing program-কে প্রশ্ন করে, বা নতুন নিয়ম দেয় (Part 6 থেকে) |
| `try counter http://rinacafe.example/` | ওই যন্ত্র থেকে ঠিকানাটি খোলে কি না, এক শব্দে (Part 7 থেকে) |
| `keys dhaka ctg`, `tunnel dhaka 10.9.0.1/24 dhaka.conf` | WireGuard-এর চাবি বানায়, আর একটি VPN-এর মুখ বসায় (Part 7 থেকে) |
| `box server docker0 menu 172.17.0.4/16` | server-এর ভেতরে একটি container-এর মতো ঘর বানায় (Part 8 থেকে) |
| `cloudroute private 0.0.0.0/0 nat` | cloud-এর route table-এ একটি লাইন লেখে; একা লিখলে সব table দেখায় (Part 8 থেকে) |
| `matrix` | কোম্পানির প্রতিটি ঘর থেকে বাকি সব ঘরের দরজায় টোকা দেয়, ফল এক ছকে (Part 9 থেকে) |
| `chief`, `falls r1`, `rises r1` | কোন রাউটার এখন প্রধান; একটির বিদ্যুৎ যায়, আবার আসে (Part 9 থেকে) |
| `lab mystery`, `answer` | ৪৮টি ভাঙা network-এর যেকোনো একটি, না বলে; পরে উত্তর (Part 9 থেকে) |
| `lab off` | সব মুছে দেয় |

- `[আউটপুট]` আপনারও হুবহু আসবে। `[নমুনা আউটপুট]`-এ সময় বা এলোমেলো নম্বর আলাদা হবে।
- `[নিজের কম্পিউটারে]` লেখা কমান্ড ল্যাবের বাইরে। `[জানালা ২]` মানে আরেকটি terminal-এ `docker exec -it netlab bash`।
- বইয়ের সব আউটপুট Linux-এ সত্যিই চালিয়ে নেওয়া। Windows বা Mac-এ Docker Desktop দিয়ে চলার কথা, তবে সেখানে আমরা পরীক্ষা করিনি।

---

**প্রস্তুত?** [অধ্যায় ১](./basics) দিয়ে শুরু করুন।
