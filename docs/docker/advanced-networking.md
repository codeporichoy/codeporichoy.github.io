# ২০. Network-এর ভেতরের কথা

> **এই অধ্যায় শেষে পারবেন:** Packet কোন পথে যায় বুঝে host, none, internal, macvlan বাছতে ও network-এর সমস্যা খুঁজতে।
>
> **আগে জানা দরকার:** [Network](./networking)

## গল্প দিয়ে শুরু

"সব ঠিক আছে, তবু যাচ্ছে না!" Network-এর সমস্যায় আন্দাজে restart দিয়ে লাভ হয় না। পানির পাইপে যেমন: কোন জোড়া পর্যন্ত পানি আসছে, সেখান থেকে খোঁজেন। তার আগে জানতে হয় পাইপ কোন পথে গেছে।

## সহজ করে ভাবুন: পাইপের নকশা

```mermaid
graph LR
    B["Browser"] -- "8080" --> H["Host<br/>iptables: DNAT"]
    H --> BR["bridge<br/>(virtual switch)"]
    BR -- "veth" --> C1["web :80"]
    BR -- "veth" --> C2["db :5432"]
```

প্রতিটি container-এর নিজের network জগৎ (namespace)। `veth` হলো এক জোড়া মুখওয়ালা তার: এক মাথা container-এ `eth0`, অন্য মাথা host-এর bridge-এ। আর `-p` মানে host-এর firewall-এ একটি নিয়ম: "৮০৮০-তে যা আসে, ওই container-এর ৮০-তে পাঠাও"।

## টার্মিনালে দেখি

### ১. নিজের চোখে

```bash
docker network create --subnet 10.10.0.0/24 lab > /dev/null
docker run -d --name web --network lab --ip 10.10.0.10 -p 8080:80 nginx:1.30-alpine > /dev/null && sleep 1
docker exec web ip -4 addr show eth0 | grep -o "inet [0-9./]*"
docker exec web ip route
docker exec web cat /etc/resolv.conf | grep nameserver
iptables -t nat -S 2> /dev/null | grep -o "dport 8080.*"
```

```text [আউটপুট]
inet 10.10.0.10/24
default via 10.10.0.1 dev eth0
10.10.0.0/24 dev eth0 scope link  src 10.10.0.10
nameserver 127.0.0.11
dport 8080 -j DNAT --to-destination 10.10.0.10:80
```

Office-এর VPN-এর সাথে ঠিকানা মিলে গেলে (দুটিই `172.18.x`) কিছু site খোলে না। তখন `--subnet` দিয়ে অন্য এলাকা দিন।

### ২. অন্য driver-গুলো

| Driver | কেমন | কখন |
| --- | --- | --- |
| `bridge` | নিজের switch | প্রায় সবসময় |
| `host` | দেয়াল নেই, host-এর network-ই | খুব বেশি port বা গতি চাই (Linux) |
| `none` | তার কাটা | network না লাগা, সন্দেহজনক কাজ |
| `macvlan` | বাড়ির router থেকে আলাদা IP | পুরোনো যন্ত্র, home lab |
| `overlay` | অনেক server জুড়ে | [Swarm](./swarm-basics) |

```bash
docker run --rm --network none alpine:3.24 sh -c 'ip -o link | grep -c .; ping -c1 -W1 1.1.1.1 2>&1 | tail -1'
docker run -d --name open --network host nginx:1.30-alpine > /dev/null && sleep 1
curl -s -o /dev/null -w 'host network, port 80: %{http_code}\n' localhost:80
docker rm -f open > /dev/null
```

```text [আউটপুট]
1
ping: sendto: Network unreachable
host network, port 80: 200
```

`host`-এ `-p`-র কোনো মানে নেই, app সরাসরি host-এর port নেয়।

### ৩. `--internal`: internet ছাড়া office

```bash
docker network create --internal vault > /dev/null
docker run -d --name safe --network vault redis:8.4-alpine > /dev/null
docker run --rm --network vault alpine:3.24 sh -c 'nc -z -w2 safe 6379 && echo "inside: ok"; nc -z -w2 1.1.1.1 443 || echo "internet: blocked"'
```

```text [আউটপুট]
inside: ok
internet: blocked
```

Database কেউ দখল করলেও ডেটা বাইরে পাঠাতে পারে না।

### ৪. সমস্যা খোঁজা, জোড়া ধরে ধরে

App `db`-তে যেতে পারছে না? এই ক্রমে:

```bash
docker run -d --name db --network lab redis:8.4-alpine > /dev/null && sleep 1
probe() { docker run --rm --network container:web alpine:3.24 sh -c "$1"; }
echo "1 same network?  $(docker inspect -f '{{range $n, $_ := .NetworkSettings.Networks}}{{$n}} {{end}}' web db | tr '\n' ' ')"
echo "2 name resolves? $(probe 'nslookup db 127.0.0.11 | grep -c "^Name"')"
echo "3 port open?     $(probe 'nc -z -w2 db 6379 && echo yes')"
echo "4 listening on?  $(docker exec db netstat -ltn | grep -m1 6379 | awk '{print $4}')"
```

```text [আউটপুট]
1 same network?  lab  lab
2 name resolves? 1
3 port open?     yes
4 listening on?  0.0.0.0:6379
```

| আটকাল কোথায় | কারণ |
| --- | --- |
| ১ | আলাদা network, `docker network connect` |
| ২ | নাম ভুল, বা default bridge |
| ৩ | app চালু হয়নি, বা port ভুল |
| ৪ | `127.0.0.1`-এ শুনছে, `0.0.0.0` চাই |

`--network container:web` মানে web-এর network-এর **ভেতরে** বসে দেখা, web-এ কোনো হাতিয়ার না থাকলেও। আরও শক্তিশালী হাতিয়ারের জন্য `nicolaka/netshoot` image জনপ্রিয় (`tcpdump`, `dig`, `mtr`)।

### ৫. Firewall

Docker নিজের নিয়ম `ufw`-এর আগে বসায়। Server-এ বাইরের লোক ঠেকাতে তিনটি পথ, সহজ থেকে কঠিন:

1. `-p` না দেওয়া, বা `127.0.0.1:` দিয়ে দেওয়া
2. Cloud provider-এর firewall (security group), যা server-এর আগেই থামায়
3. `DOCKER-USER` chain-এ নিজের নিয়ম, Docker এটি মোছে না:

```bash [চালাবেন না]
sudo iptables -I DOCKER-USER -i eth0 -p tcp -m conntrack --ctorigdstport 8080 ! -s 203.0.113.7 -j DROP
```

### ৬. macvlan

```bash [চালাবেন না]
docker network create -d macvlan --subnet 192.168.1.0/24 --gateway 192.168.1.1 \
  --ip-range 192.168.1.200/29 -o parent=eth0 home
docker run -d --network home --ip 192.168.1.201 pihole/pihole
```

Router-এর চোখে container-টি আলাদা একটি computer। তবে host নিজে সেই container-কে সরাসরি পায় না, আর বেশিরভাগ WiFi ও cloud-এ চলে না।

## বলুন তো, কেন চলে না?

`web` চলছে `--network host`, `db` চলছে `--network shop`। `web` থেকে `db:5432` খোলে না।

::: details উত্তর দেখুন
`host` network-এ থাকা container Docker-এর DNS আর `shop` network কোনোটিরই অংশ নয়। হয় `db`-কে `-p 127.0.0.1:5432:5432` দিয়ে `localhost`-এ ডাকুন, নয়তো `web`-কেও `shop`-এ আনুন (বেশি ভালো)।
:::

## সাধারণ ভুল

**১. সমস্যা হলেই `--network host`।** দেয়াল তুলে দেওয়া সমাধান নয়, port-ও সব ফাঁকা হয়।

**২. `ping` দিয়ে port পরীক্ষা।** `ping` চললেও port বন্ধ থাকতে পারে। `nc -z নাম port`।

**৩. স্থির `--ip` দিয়ে সব সাজানো।** নাম দিয়ে কাজ হলে IP লিখবেন না।

## পাঁচ লাইনে সারাংশ

1. veth তার, bridge switch, iptables দরজা।
2. `host` দেয়ালহীন, `none` তারহীন, `--internal` internet-হীন।
3. খোঁজার ক্রম: network, নাম, port, কোথায় শুনছে।
4. Docker `ufw`-এর আগে, নিজের নিয়ম `DOCKER-USER`-এ।
5. ঠিকানা ধাক্কা খেলে `--subnet`।

## নিজেকে যাচাই করুন

**১. Container-এর ভেতরে internet নেই, host-এ আছে।**

::: details উত্তর
DNS দেখুন (`--dns 1.1.1.1` দিয়ে পরীক্ষা), VPN বা firewall, আর subnet-এর ধাক্কা।
:::

**২. `docker network prune` কী মোছে?**

::: details উত্তর
যেসব network-এ কেউ নেই। চলন্ত কিছুর ক্ষতি হয় না।
:::

## হাতে-কলমে

`front` ও `--internal` `back` বানান। `api` দুটিতেই। প্রমাণ করুন: `api` internet পায়, `cache` পায় না, `api` থেকে `cache` পাওয়া যায়।

::: details সমাধান
```bash
docker network create front > /dev/null; docker network create --internal back > /dev/null
docker run -d --name cache --network back redis:8.4-alpine > /dev/null
docker run -d --name api --network front alpine:3.24 sleep 300 > /dev/null
docker network connect back api; sleep 1
docker exec api nc -z -w3 1.1.1.1 443 && echo "api -> internet: yes"
docker exec cache nc -z -w3 1.1.1.1 443 || echo "cache -> internet: no"
docker exec api nc -z -w3 cache 6379 && echo "api -> cache: yes"
```

```text [আউটপুট]
api -> internet: yes
cache -> internet: no
api -> cache: yes
```
:::

## রিভিশন

- Browser থেকে container পর্যন্ত পথটি বলুন।
- চার ধাপের খোঁজ কী কী?
- `--internal` কোন বিপদ কমায়?
