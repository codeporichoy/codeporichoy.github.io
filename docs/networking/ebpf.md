# ৬৫. eBPF: kernel-এর ভেতরে ছোট পাহারাদার

> **এই অধ্যায় শেষে পারবেন:** নিজের লেখা ছোট একটি program kernel-এর ভেতরে চালিয়ে চিঠি গুনতে আর ফেলতে, kernel কেন আপনার program ফিরিয়ে দেয় তা পড়তে, আর "tcpdump কিছু দেখায় না, firewall-ও না, তবু চিঠি উধাও" ধাঁধার উত্তর দিতে।
>
> **আগে জানা দরকার:** [খামের ভেতর খাম](./tcp-ip-model), [Firewall](./firewall), [Monitoring](./monitoring)। C ভাষা অল্প চিনলে সুবিধা, না চিনলেও চলবে।

## ঘটনাটি: যে চিঠি কেউ দেখেনি

দোকানের laptop হঠাৎ রাউটারকে আর পায় না। বাকি সবাই পায়। রাফি এখন অভিজ্ঞ, তাই ক্রম ধরে এগোলেন। তার ঠিক। Switch পৌঁছে দিচ্ছে। রাউটারে `nft list ruleset`: laptop-এর নামে কিছু নেই। রাউটারের card-এ `tcpdump`: laptop থেকে **কোনো চিঠিই আসছে না**।

"চিঠি তাহলে switch আর রাউটারের মাঝের তারে হারাচ্ছে?" সেখানে তো এক হাত তার, আর বাকি সবার চিঠি ওই তার দিয়েই আসছে।

তুহিন একটি command দিলেন, `ip link show lan`। লম্বা লাইনের মাঝে তিনটি অক্ষর: `xdp`। "গত মাসে আক্রমণ ঠেকাতে কেউ একটি পাহারাদার বসিয়েছিল। সে দাঁড়ায় `tcpdump`-এরও **আগে**।"

## সহজ উপমা: কারখানার ভেতরে অতিথি-পরিদর্শক

Kernel একটি ব্যস্ত কারখানা। ভেতরে কী হচ্ছে জানতে আগে দুটি পথ ছিল। এক, দরজার বাইরে দাঁড়িয়ে যা বেরোয় তা দেখা। দুই, কারখানার যন্ত্রই বদলে ফেলা, তাতে ভুল হলে পুরো কারখানা বন্ধ।

**eBPF** তৃতীয় পথ। কারখানার নির্দিষ্ট কিছু জায়গায় ছোট মঞ্চ আছে। আপনি একজন পরিদর্শক পাঠাতে পারেন, যিনি সেখানে দাঁড়িয়ে পাশ দিয়ে যাওয়া প্রতিটি জিনিস দেখবেন, গুনবেন, কোথাও কোথাও সরিয়েও দেবেন। কিন্তু ঢোকার আগে তাঁর **পুরো নির্দেশনামা** পরীক্ষা হয়: তিনি কি নিজের সীমার বাইরে হাত দেবেন? কখনো থামবেন না এমন ঘোরায় পড়বেন? একটিও সন্দেহ থাকলে ঢুকতে দেওয়া হয় না।

এই পরীক্ষকের নাম **verifier**। তাঁর কারণেই চলন্ত server-এ, restart ছাড়া, kernel-এর ভেতরে নিজের code চালানো যায়।

## ল্যাবে: গোনা আর ফেলা, চল্লিশ লাইনে

প্রথম মঞ্চটির নাম **XDP**। চিঠি card থেকে উঠেই এখানে আসে, kernel তার জন্য কোনো খাতা খোলার আগেই। আমাদের পরিদর্শক দুটি কাজ করবে: প্রতিটি প্রেরকের চিঠি গুনবে, আর `192.168.1.12` (laptop) হলে ফেলে দেবে।

```c [guard.c]
#include <linux/bpf.h>
#include <linux/if_ether.h>
#include <linux/ip.h>
#include <bpf/bpf_helpers.h>
#include <bpf/bpf_endian.h>

struct {                                        /* a notebook that people outside can read too */
    __uint(type, BPF_MAP_TYPE_HASH);
    __uint(max_entries, 1024);
    __type(key, __u32);                         /* who sent it */
    __type(value, __u64);                       /* how many letters */
} seen SEC(".maps");

SEC("xdp")
int guard(struct xdp_md *ctx)
{
    void *data = (void *)(long)ctx->data;
    void *end = (void *)(long)ctx->data_end;
    struct ethhdr *eth = data;
    struct iphdr *ip = data + sizeof(*eth);

    if ((void *)(ip + 1) > end)                 /* too short to hold an IP header */
        return XDP_PASS;
    if (eth->h_proto != bpf_htons(ETH_P_IP))    /* ARP and others: not our business */
        return XDP_PASS;

    __u32 from = ip->saddr;
    __u64 one = 1, *count = bpf_map_lookup_elem(&seen, &from);
    if (count)
        __sync_fetch_and_add(count, 1);
    else
        bpf_map_update_elem(&seen, &from, &one, BPF_ANY);

    if (from == bpf_htonl(0xC0A8010C))          /* 192.168.1.12 */
        return XDP_DROP;
    return XDP_PASS;
}

char LICENSE[] SEC("license") = "GPL";
```

উপর থেকে পড়ুন:

- `seen` একটি খাতা, নাম **map**। Kernel-এর ভেতরের program আর বাইরের program দুজনেই এটি পড়তে পারে। খবর বের করার এটিই পথ।
- `ctx->data` থেকে `data_end`: চিঠিটি memory-র কোথায় শুরু, কোথায় শেষ। তারপর Ethernet-এর মাথা, তারপর IP-র, ঠিক [চতুর্থ অধ্যায়ের](./tcp-ip-model) খামের ক্রমে।
- ফেরত দেওয়া শব্দটিই রায়: `XDP_PASS` মানে এগোও, `XDP_DROP` মানে এখানেই শেষ।
- `0xC0A8010C` হলো ১৯২.১৬৮.১.১২, চারটি সংখ্যা ষোলোর হিসাবে।

বানাই, আর রাউটারের ভেতরের card-এ বসাই। (`compile`, `attach`, `counted` ল্যাবের ছোট নাম, ভেতরের command নিচে আছে।)

```bash
lab shop > /dev/null
compile guard.c
attach router lan guard.o
for m in counter laptop; do echo "$m: $(on $m ping -c 3 -i 0.2 -W 1 192.168.1.1 | grep -o '[0-9]* received')"; done
counted seen
```

```text [আউটপুট]
counter: 3 received
laptop: 0 received
192.168.1.12    3
192.168.1.10    3
```

কাউন্টারের তিনটি গেছে, laptop-এর তিনটি **গোনা হয়েছে, কিন্তু এগোয়নি**। রাউটার restart হয়নি, কোনো module লাগেনি, kernel-এর source ছোঁয়া হয়নি।

::: details আসল command তিনটি
```text [চালাবেন না]
bpf-gcc -O2 -gbtf -mcpu=v3 -isystem /usr/include … -c guard.c -o guard.o     # C থেকে eBPF
ip link set dev lan xdp obj guard.o sec xdp                                  # card-এ বসানো
bpftool map dump name seen                                                   # খাতা পড়া
```
বেশির ভাগ লেখায় compiler হিসেবে `clang -target bpf` দেখবেন, কাজ একই।
:::

## রহস্যের সমাধান: কে কার আগে দাঁড়ায়

রাফির তিনটি প্রমাণ ল্যাবে মিলিয়ে নিই:

```bash
on laptop ping -c 1 -W 1 192.168.1.1 | grep -o "[0-9]* received"
echo "rules of nft about the laptop: $(on router nft list ruleset | grep -c 192.168.1.12)"
spy router lan "icmp and src 192.168.1.12" on laptop ping -c 1 -W 1 192.168.1.1 | grep -c "^IP"
spy sw router "icmp and src 192.168.1.12" on laptop ping -c 1 -W 1 192.168.1.1 | grep -c "^IP"
ip -n router link show lan | grep -o "xdp" | head -n 1
```

```text [আউটপুট]
0 received
rules of nft about the laptop: 0
0
1
xdp
```

Switch-এর যে port রাউটারের দিকে, সেখানে চিঠি আছে (`1`)। রাউটারের card-এ `tcpdump`-এ নেই (`0`)। Firewall-এ নামগন্ধ নেই। শেষ লাইনে একমাত্র সূত্র। কারণ একটি চিঠি রাউটারে ঢুকে এই ক্রমে হাঁটে:

```mermaid
flowchart LR
  A[card] --> B["XDP<br/>আমাদের program"]
  B --> C["tcpdump<br/>এখানে দেখে"]
  C --> D["tc<br/>দ্বিতীয় মঞ্চ"]
  D --> E["nft / iptables"]
  E --> F["রাউটিং, socket"]
```

`tcpdump` যাকে "তারে যা আছে" বলে জানি, সেটি আসলে "XDP পেরিয়ে যা এসেছে"। তাই `tcpdump`-এ কিছু না দেখলে "চিঠি আসেনি" বলার আগে দুটি জিনিস দেখুন: card-এর গায়ে `xdp`, আর card-এর নিজের গুনতি।

```bash
detach router lan
on laptop ping -c 1 -W 1 192.168.1.1 | grep -o "[0-9]* received"
```

```text [আউটপুট]
1 received
```

(তুলে নেওয়ার সাথে সাথে খাতাটিও গেল, কারণ আর কেউ সেটি ধরে নেই।)

এত আগে দাঁড়ানোর লাভ কী? [ভিড়ের আক্রমণে](./ddos) প্রতিটি বাজে চিঠির জন্য kernel যত কম খাটে, তত ভালো। XDP-তে ফেললে সে খাতা খোলে না, পথ খোঁজে না, নিয়মের তালিকা পড়ে না। ভালো card-এ একটি CPU সেকেন্ডে এক কোটির মতো চিঠি এভাবে ফেলতে পারে। বড় বড় CDN আর cloud তাদের সামনের পাহারা আর load balancer এই মঞ্চেই চালায়।

## পরীক্ষক যখন "না" বলেন

`guard.c`-র এই লাইনটি নিরীহ দেখায়: `if ((void *)(ip + 1) > end) return XDP_PASS;`। "চিঠি যথেষ্ট লম্বা তো?" এটি মুছে দিয়ে দেখি:

```bash
sed '/too short to hold/,+1d' guard.c > careless.c
compile careless.c
attach router lan careless.o 2>&1 | grep -m 2 -E "invalid access|outside"
ip -n router link show lan | grep -c xdp
```

```text [নমুনা আউটপুট]
invalid access to packet, off=12 size=1, R1(id=0,off=12,r=0)
R1 min value is outside of the allowed memory range
0
```

Compiler কিছু বলেনি, C-র নিয়মে code ঠিক। কিন্তু kernel ঢুকতে দেয়নি (`0`): "চিঠির সীমার বাইরে পড়ার চেষ্টা"। পাঁচ byte-এর একটি ভাঙা চিঠি এলে এই program অন্যের memory পড়ে ফেলত। Verifier program-টি **চালিয়ে** দেখে না, প্রতিটি সম্ভাব্য পথ হেঁটে প্রমাণ চায়। আপনি জানেন চিঠি লম্বা, সে জানে না, যতক্ষণ না আপনি code-এ জিজ্ঞেস করেন।

তার আরও দাবি: ঘোরা (loop) শেষ হবে এটি প্রমাণ করা যেতে হবে, memory শুধু অনুমোদিত জায়গায়, আর kernel-এর কাজ ডাকা যাবে শুধু নির্দিষ্ট তালিকা থেকে। বিনিময়ে একটি শব্দ: একবার ঢুকলে আপনার program server নামাতে পারবে না। (Verifier নিজেও program, তারও ত্রুটি বেরিয়েছে, তাই সাধারণ user-কে eBPF চালাতে দেওয়া বেশির ভাগ Linux-এ বন্ধ থাকে।)

## শুধু পাহারা নয়, প্রশ্ন করাও

XDP একটি মঞ্চ। আরও শত শত আছে: একটি connection খোলার মুহূর্তে, একটি packet আবার পাঠানোর মুহূর্তে, kernel কোনো চিঠি ফেলে দেওয়ার মুহূর্তে। C না লিখেও এক লাইনে প্রশ্ন করা যায়, `bpftrace` দিয়ে:

```bash [নিজের কম্পিউটারে]
# কোন program কার সাথে নতুন আলাপ খুলছে?
sudo bpftrace -e 'kprobe:tcp_v4_connect { @[comm] = count(); }'

# কোন ঠিকানার দিকে চিঠি বারবার পাঠাতে হচ্ছে?
sudo bpftrace -e 'tracepoint:tcp:tcp_retransmit_skb { @[ntop(args.daddr)] = count(); }'

# Kernel চিঠি ফেলছে কেন? (কারণসহ!)
sudo bpftrace -e 'tracepoint:skb:kfree_skb { @[args.reason] = count(); }'
```

(`Ctrl+C` দিলে গুনতি ছাপায়। আমরা এগুলো ল্যাবে রাখিনি, কারণ kernel সবার এক, তাই আপনার কম্পিউটারের সব program-এর খবর এতে আসে।) তৃতীয়টি ভাবুন: এত দিন "কোথাও হারাচ্ছে" পর্যন্ত গিয়ে থামতে হতো। এখন kernel নিজেই বলে, `NETFILTER_DROP`, `NO_SOCKET`, `TCP_OLD_SEQUENCE`। লেখার আগেই তৈরি এমন অনেক যন্ত্র `bcc-tools`-এ আছে: `tcpconnect`, `tcpretrans`, `tcplife`।

`tcpdump`-এর সাথে তফাতটি ধরুন। সে চিঠির **কপি** এনে বাইরে দেয়, লাখো চিঠি মানে লাখো কপি। eBPF ভেতরেই গুনে শুধু **উত্তরটি** দেয়। তাই ব্যস্ত server-এও চালানো যায়।

## কোথায় কোথায় দেখা পাবেন

- **Kubernetes:** Cilium-এর মতো CNI [Service-এর DNAT](./kubernetes-network) আর NetworkPolicy eBPF দিয়ে করে। হাজার Service-এও লম্বা তালিকা পড়তে হয় না, খাতায় এক খোঁজ।
- **নজরদারি:** কোন pod কার সাথে কথা বলে তার মানচিত্র, program-এ এক লাইন না বদলে।
- **নিরাপত্তা:** কোন process হঠাৎ অচেনা ঠিকানায় যাচ্ছে।

আর সেই সাথে নতুন ধরনের ধাঁধা, রাফির মতো। যে server-এ eBPF চলে, সেখানে `nft list ruleset` আর পুরো সত্যি নয়।

```bash [নিজের কম্পিউটারে]
sudo bpftool net show          # কোন card-এ কী বসানো
sudo bpftool prog show         # ভেতরে কারা আছে, কবে থেকে
```

## বলুন তো, কী হবে?

১. `guard` বসানো অবস্থায় laptop থেকে website খুলতে গেলে রাউটারের [conntrack](./nat)-এ কী দেখবেন?

::: details উত্তর
কিছুই না। Conntrack অনেক পরের মঞ্চ, চিঠি সেখানে পৌঁছায়ইনি। Laptop-এর দিকে দেখবেন `SYN` বারবার যাচ্ছে, উত্তর নেই, ঠিক চুপচাপ `drop`-এর মতো।
:::

২. একই program `lan`-এর বদলে `wan`-এ বসালেন। Laptop আটকাবে?

::: details উত্তর
না। XDP দেখে শুধু **ঢোকার** চিঠি। `wan` দিয়ে ঢোকে internet থেকে আসা উত্তর, যাদের প্রেরক website, laptop নয়। আর বেরোনোর সময় laptop-এর নামও NAT-এ বদলে গেছে। কোন মঞ্চ, কোন দিক, এ দুটি আগে।
:::

## সাধারণ ভুল

১. **eBPF দিয়ে শুরু করা।** "কোন চিঠি, কোথা পর্যন্ত" প্রশ্নের উত্তর আশি ভাগ সময় `ss`, `tcpdump` আর গুনতিতেই মেলে। এটি শেষ বিশ ভাগের যন্ত্র।

২. **হাতে বসিয়ে ভুলে যাওয়া।** `ip link`-এর এক কোণে তিনটি অক্ষর ছাড়া কোনো চিহ্ন থাকে না। কে, কবে, কেন বসালেন, লিখে রাখুন, আর বসানোর কাজটি কোনো service-এর হাতে দিন, হাতের নয়।

৩. **এক kernel-এ চলে মানে সবখানে চলে ভাবা।** `kprobe` kernel-এর ভেতরের function-এর নামে বসে, আর সেই নাম বদলায়। `tracepoint` বেশি স্থির, থাকলে সেটি নিন।

## পাঁচ লাইনে সারাংশ

- eBPF মানে চলন্ত kernel-এর ভেতরে যাচাই করা ছোট program।
- Verifier প্রমাণ ছাড়া ঢুকতে দেয় না: সীমা, শেষ হওয়া, অনুমোদিত কাজ।
- XDP সবচেয়ে আগের মঞ্চ; সেখানে ফেলা চিঠি `tcpdump` আর firewall দেখে না।
- Map হলো ভেতর-বাইরের ভাগ করা খাতা।
- `bpftrace` এক লাইনে প্রশ্ন করে, আর শুধু উত্তরটি বের করে আনে।

## নিজেকে যাচাই করুন

১. Kernel module আর eBPF program, দুটিই ভেতরে চলে। তফাত?

::: details উত্তর
Module যা খুশি করতে পারে, একটি ভুলে পুরো যন্ত্র থামে, আর প্রায়ই kernel-এর version ধরে আলাদা বানাতে হয়। eBPF যাচাই পেরিয়ে ঢোকে, পারে কম, কিন্তু ভাঙে না। বেশি ক্ষমতা আর বেশি নিশ্চয়তার বদল।
:::

২. `tcpdump`-এ চিঠি আছে, program পায় না। XDP সন্দেহের তালিকায় থাকবে?

::: details উত্তর
না, XDP `tcpdump`-এর আগে, তাই দেখা গেলে XDP পেরিয়েছে। সন্দেহ পরের মঞ্চগুলোয়: `tc`, firewall, পথ (`rp_filter`), তারপর socket। চিঠি শেষ কোথায় দেখা গেছে, তার পরের মঞ্চ থেকে খোঁজা শুরু।
:::

## হাতে-কলমে

`guard.c` বদলে `ports.c` বানান: কাউকে ফেলবে না, শুধু গুনবে রাউটারের দিকে আসা TCP-র `SYN` চিঠি, প্রেরক ধরে। তারপর laptop-কে একটু বেশি টোকা দিতে দিন।

::: details সমাধান
```c [ports.c]
#include <linux/bpf.h>
#include <linux/if_ether.h>
#include <linux/in.h>
#include <linux/ip.h>
#include <linux/tcp.h>
#include <bpf/bpf_helpers.h>
#include <bpf/bpf_endian.h>

struct {
    __uint(type, BPF_MAP_TYPE_HASH);
    __uint(max_entries, 1024);
    __type(key, __u32);
    __type(value, __u64);
} knocks SEC(".maps");

SEC("xdp")
int ports(struct xdp_md *ctx)
{
    void *data = (void *)(long)ctx->data;
    void *end = (void *)(long)ctx->data_end;
    struct ethhdr *eth = data;
    struct iphdr *ip = data + sizeof(*eth);
    struct tcphdr *tcp = (void *)(ip + 1);       /* true when the IP header has no options */

    if ((void *)(tcp + 1) > end || eth->h_proto != bpf_htons(ETH_P_IP))
        return XDP_PASS;
    if (ip->ihl != 5 || ip->protocol != IPPROTO_TCP || !tcp->syn || tcp->ack)
        return XDP_PASS;

    __u32 from = ip->saddr;
    __u64 one = 1, *count = bpf_map_lookup_elem(&knocks, &from);
    if (count)
        __sync_fetch_and_add(count, 1);
    else
        bpf_map_update_elem(&knocks, &from, &one, BPF_ANY);
    return XDP_PASS;
}

char LICENSE[] SEC("license") = "GPL";
```

```bash
compile ports.c; attach router lan ports.o
on counter curl -s -o /dev/null http://198.51.100.80/
on laptop nmap -Pn -n -p 1-20 --max-retries 0 192.168.1.1 > /dev/null
counted knocks
detach router lan
```

```text [আউটপুট]
192.168.1.12    20
192.168.1.10    1
```

একজন এক পাতার জন্য একটি দরজায় গেলেন, আরেকজন এক নিঃশ্বাসে কুড়িটিতে। [Scan চেনার](./exposed-doors) পুরো কাজটি kernel-এর ভেতরে, একটিও চিঠির কপি বাইরে না এনে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Verifier কোন তিনটি জিনিস চায়?
- Card থেকে socket পর্যন্ত মঞ্চগুলোর ক্রম?
- `tcpdump` শূন্য, card-এর গুনতি বাড়ছে: কী দেখবেন?
- Map ছাড়া eBPF program-এর খবর বেরোত না কেন?

---

**পরের অধ্যায়:** [Part 8 রিভিশন: ছয়টি আধুনিক ধাঁধা](./part8-review)
