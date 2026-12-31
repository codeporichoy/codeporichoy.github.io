# ৭২. হস্তান্তর: যে নিয়মের কথা কেউ জানত না

> **এই অধ্যায় শেষে পারবেন:** চলমান settings আর লেখা settings-এর অমিল (drift) নিজে থেকে ধরতে, একটি বদল এমনভাবে বসাতে যেন দোকান ভুগলে সেটি নিজেই ফিরে যায়, আর network-টি অন্য কারও হাতে তুলে দেওয়ার মতো কাগজ লিখতে।
>
> **আগে জানা দরকার:** [এক রাতে বাসা বদল](./company-build), [দুই রাউটার, দুই লাইন](./company-doors), [Monitoring](./monitoring)

## ঘটনাটি: তিন সপ্তাহের ফাঁকা ছবি

গুদামে চুরি হলো। রিনা চিলেকোঠার recorder-এর ছবি চাইলেন। Recorder-টিও চোর নিয়ে গেছে, তবে তাতে সমস্যা নেই: প্রতি রাতে ছবির একটি copy cloud-এ যায়।

Cloud-এ শেষ ছবিটি তিন সপ্তাহ আগের।

সবাই সেই দিনটি মনে করার চেষ্টা করলেন। কেউ কিছু বদলায়নি। Network ঠিক ছিল, নালিশ ছিল না, `verify.py` শূন্য অমিল দেখাত। শুধু সেই সপ্তাহে `r1`-এর power supply বদলানো হয়েছিল, ঘণ্টা দুয়েকের কাজ, দায়িত্ব নিয়েছিল `r2`, সব নিখুঁত।

রাফি হঠাৎ চুপ হয়ে গেলেন। তারও মাসখানেক আগে, এক রাতে, recorder-কে cloud-এ যেতে দেওয়ার জন্য তিনি একটি নিয়ম লিখেছিলেন। তাড়া ছিল। সোজা `r1`-এ, হাতে।

## সহজ উপমা: ফ্রিজের গায়ে লাগানো চিরকুট

রেসিপির খাতায় লেখা, চায়ে এক চামচ চিনি। একদিন কেউ ফ্রিজের গায়ে চিরকুট লাগালেন: "রিনার চায়ে চিনি নয়।" সবাই জানে, সব ঠিক চলে। তারপর একদিন ফ্রিজ বদলানো হলো।

চিরকুট খারাপ নয়, কিন্তু সেটি **খাতার বাইরে** থাকা একটি সত্য। তার আয়ু ফ্রিজের আয়ু।

Network-এ এর নাম **drift**: যা চলছে, আর যা লেখা আছে, দুটির ধীরে ধীরে সরে যাওয়া। প্রতিটি চিরকুট লাগানোর সময় যুক্তিসঙ্গত। বিপদ জমে চুপচাপ, আর ধরা পড়ে যেদিন যন্ত্র নতুন করে চালু হয়, মানে সবচেয়ে খারাপ দিনে।

## ল্যাবে: চিরকুটের জীবন

```bash
lab company >/dev/null
upload() { on attic curl -sk -m 2 -o /dev/null https://198.51.100.80/ && echo "$1: the film is copied" || echo "$1: nothing goes out"; }
upload "before"
on r1 nft insert rule ip company through iifname '"lan.40"' oifname '"isp1"' tcp dport 443 accept
upload "that night"
```

```text [আউটপুট]
before: nothing goes out
that night: the film is copied
```

ক্যামেরাদের ঘর (`lan.40`) থেকে শুধু ৪৪৩ দিয়ে বাইরে। নিয়মটি ভালো, এমনকি ভালোভাবে সরু। দোষ শুধু জায়গায়। এবার মাসখানেক পরের সেই সপ্তাহ:

```bash
falls r1; waitchief r2; upload "r2 is chief"
rises r1; waitchief r1; upload "r1 is back"
matrix | python3 /etc/company/verify.py /etc/company/company.plan
```

```text [আউটপুট]
r2 is chief: nothing goes out
r1 is back: nothing goes out
0 differences between the plan and the network
```

দুবার মরল। প্রথমবার, কারণ `r2` কোনো দিন এই নিয়মের কথা শোনেনি। দ্বিতীয়বার, কারণ `r1` ফিরেছে **খাতা পড়ে**, আর খাতায় চিরকুট নেই।

আর শেষ লাইনটি নিষ্ঠুর: শূন্য অমিল। `verify.py` মিথ্যা বলেনি। Network এখন হুবহু নকশার মতো, আর নকশাই অসম্পূর্ণ। উল্টো, চিরকুট যতদিন **ছিল**, ততদিন কোনো পরীক্ষা বলতে পারত, "একটি জিনিস লেখা নেই।" সেই পরীক্ষাটিই ছিল না।

## রহস্যের সমাধান: অমিল ধরার চৌকিদার

File-এর নিয়ম আর চলতি নিয়ম সরাসরি মেলানো যায় না, কারণ `nft` নিজের ঢঙে সাজিয়ে দেখায়। কৌশল: একটি ফাঁকা [namespace](./namespaces) বানিয়ে file-টি সেখানে তোলা, তারপর দুই জায়গার তালিকা একই command-এ দেখা:

```bash [drift.sh]
# drift.sh: is what runs on the routers still what the files say?
for r in r1 r2; do
  ip netns add paper
  ip netns exec paper nft -f /etc/company/$r/rules.nft
  if diff <(ip netns exec paper nft -s list ruleset) <(ip netns exec $r nft -s list ruleset) >/tmp/drift; then
    echo "$r: as written"
  else
    echo "$r: DRIFTED"; grep '^[<>]' /tmp/drift | sed 's/^</  only on paper: /; s/^>/  only in the machine: /' | tr -s ' \t' ' '
  fi
  ip netns del paper
done
```

```bash
bash drift.sh
on r1 nft insert rule ip company through iifname '"lan.40"' oifname '"isp1"' tcp dport 443 accept
bash drift.sh
```

```text [আউটপুট]
r1: as written
r2: as written
r1: DRIFTED
 only in the machine: iifname "lan.40" oifname "isp1" tcp dport 443 accept
r2: as written
```

এটি প্রতি রাতে একবার চললে রাফি পরদিন সকালেই একটি বার্তা পেতেন: "যন্ত্রে এমন একটি নিয়ম আছে, যেটি কাগজে নেই।" তখন মাত্র দুটি সৎ উত্তর: হয় কাগজে তুলুন, নয় যন্ত্র থেকে মুছুন। "পরে দেখব" তৃতীয় উত্তরটিই তিন সপ্তাহের ফাঁকা ছবি।

`only on paper`-ও আসতে পারে: কেউ তাড়াহুড়োয় একটি নিষেধ **তুলে দিয়েছিলেন**, আর ফেরাতে ভুলে গেছেন। সেটি আরও ভয়ের।

## বদল, যেটি নিজেই ফিরে যেতে জানে

চিরকুটের আসল কারণ আলসেমি নয়, **ভয় আর ঝামেলা**। ঠিক পথটি যদি পাঁচ ধাপের হয় আর ভুল পথটি এক লাইনের, রাত এগারোটায় সবাই ভুল পথে যাবে। তাই ঠিক পথটিকেই এক লাইনের বানাতে হবে, আর নিরাপদ।

প্রথমে একটি ছোট তালিকা: দোকান চলতে হলে যা যা **সত্যি হতেই হবে**। এটি নকশা থেকে আলাদা, ইচ্ছা করেই। নকশায় ভুল হলে `verify.py` সেই ভুলের সাথেই মেলাবে। এই তালিকা মেলায় দোকানের সাথে:

```text [must.txt]
counter http://198.51.100.80/ yes
counter http://10.47.2.60:5432/ yes
karim http://10.47.2.60:5432/ yes
guest http://198.51.100.80/ yes
guest http://10.47.2.60:5432/ no
```

```bash [change.sh]
# change.sh <new plan>: write it, put it to work, and go back by ourselves if the shop suffers
. /etc/lab/lab.sh; cd /etc/company
must() {
  local who url want got
  while read -r who url want; do
    on $who curl -s -m 2 -o /dev/null $url </dev/null && got=yes || got=no
    [ $got = $want ] || { echo "  $who -> $url should be $want, and it is $got"; return 1; }
  done <must.txt
}
install() { ./apply.sh r2 && ./apply.sh r1 && waitchief r1 && sleep 1; }

rm -rf before; mkdir before; cp -r company.plan r1 r2 before/
diff company.plan "$1" | grep '^[<>]'
cp "$1" company.plan
if python3 make.py company.plan && install && must; then
  echo "kept"
else
  cp -r before/. .; install; must && echo "went back to the plan of before"
fi
```

পড়ে নিন, কারণ ক্রমটিই শিক্ষা। আগেরটির copy, কী বদলাচ্ছে তা পর্দায়, নতুন লেখা, **আগে `r2` তারপর `r1`** (বাড়তিটি আগে, যেন কাজের যন্ত্রটি সবার শেষে নড়ে), তারপর পরীক্ষা। পরীক্ষায় ফেল করলে মানুষের অপেক্ষা না করে ফেরত।

Recorder-এর নিয়মটি এবার ঠিক পথে:

```bash
cp must.txt /etc/company/
cp /etc/company/company.plan new.plan; echo "allow things   internet  443" >> new.plan
bash change.sh $PWD/new.plan
upload "now"; falls r1; waitchief r2; upload "r2 is chief"; rises r1; waitchief r1; upload "r1 is back"
bash drift.sh
```

```text [আউটপুট]
> allow things   internet  443
4 rooms, 7 permissions, written for r1 and r2
kept
now: the film is copied
r2 is chief: the film is copied
r1 is back: the film is copied
r1: as written
r2: as written
```

একই নিয়ম, এবার দুই রাউটারে, আর restart-এর পরেও। আর এখন একটি খারাপ বদল। ধরুন খাবার পৌঁছে দেওয়ার app-এর লোক বললেন, "আমাদের ছেলেরা Wi-Fi থেকে order দেখবে, একটা লাইন যোগ করে দিন":

```bash
cp /etc/company/company.plan new.plan; echo "allow guests   servers   5432" >> new.plan
bash change.sh $PWD/new.plan
on guest curl -s -m 1 http://10.47.2.60:5432/ || echo "guest: closed"
tail -n 1 /etc/company/company.plan
```

```text [আউটপুট]
> allow guests   servers   5432
4 rooms, 8 permissions, written for r1 and r2
  guest -> http://10.47.2.60:5432/ should be no, and it is yes
went back to the plan of before
guest: closed
allow things   internet  443
```

নকশা ব্যাকরণে শুদ্ধ, program খুশি, settings বসেও গেল। কিন্তু "ক্রেতার phone থেকে database নয়" কথাটি রিনা নিজে বলেছিলেন, আর `must.txt` সেটি মনে রেখেছে। কয়েক সেকেন্ডের মধ্যে সব আগের জায়গায়।

(ওই কয়েক সেকেন্ড দরজাটি খোলা ছিল, সেটিও সত্যি। তাই এমন বদল আগে [ল্যাবে](./namespaces) চালানো ভালো, আর নিজে-ফেরা হলো শেষ জাল, প্রথমটি নয়।)

বড় কোম্পানির রাউটারে এই গুণের নাম `commit confirmed`: "দশ মিনিটের মধ্যে আমি 'ঠিক আছে' না বললে আগের অবস্থায় ফেরো।" নিজেকে বাইরে আটকে ফেললেও দশ মিনিট পরে দরজা নিজে খোলে।

::: details company.plan কোথায় রাখব?
[Git](/git/)-এ। প্রতিটি বদলের পাশে কে, কবে, **কেন**। `before` folder এক ধাপ পেছনে যেতে পারে, Git যেকোনো ধাপে। শুধু চাবি আর password সেখানে নয় (`vpn.conf`), সেগুলো আলাদা, তালাবন্ধ জায়গায়, আর তার একটি copy ভবনের বাইরে।
:::

## এক পাতার কাগজ

রাফি ছুটিতে, রাত তিনটা, internet নেই, আর যে মানুষটি সামনে তিনি network জানেন না। তাঁর জন্য কাগজ একটিই পাতা, দেয়ালে **ছাপানো** (internet না থাকলে online পাতা খুলবে না):

```text [নমুনা]
INTERNET নেই? এই ক্রমে:
1. দুটি রাউটারের বাতি জ্বলে?  r1 নিচতলার আলমারি, r2 দোতলা। একটি জ্বললেই চলার কথা।
2. phone-এর mobile data বন্ধ করে দেখুন: শুধু একটি যন্ত্রে, না সবার?
3. সবার: isp1-কে ফোন  09xxx  (গ্রাহক নম্বর: ...), isp2-কে ফোন  09xxx  (গ্রাহক নম্বর: ...)
4. রাউটার বন্ধ করে চালু করা যাবে। একবার। আগে সময় আর কোন বাতি জ্বলছিল লিখুন।
যা করবেন না: তার খুলে অন্য জায়গায় লাগানো, reset লেখা ছিদ্রে কলম ঢোকানো।
তারপর: রাফি 01xxx, তুহিন 01xxx
```

আর যিনি network বোঝেন, তাঁর জন্য আলাদা folder, ছয়টি জিনিস:

1. `company.plan`, আর সেটি থেকে সব বানানোর নিয়ম।
2. চারটি কাগজ, বিশেষ করে "কী ভাঙলে কী হবে", আর **কেন** এভাবে।
3. চাবি আর password কোথায়, কার কাছে। কাগজে password নয়, জায়গার নাম।
4. লাইন, domain, certificate, cloud: কার নামে, কবে মেয়াদ শেষ। **কোম্পানির নামে**, রাফির নিজের email-এ নয়।
5. যা জেনেও মেনে নেওয়া হয়েছে।
6. শেষ মহড়ার তারিখ, আর কয় সেকেন্ড লেগেছিল।

হস্তান্তর হয়েছে কি না তার পরীক্ষা সহজ: নতুন মানুষটি, শুধু এই folder হাতে, ফাঁকা একটি যন্ত্রকে `r2` বানাতে পারেন? রাফি পাশে বসে থাকবেন, আর **কথা বলবেন না**।

## বলুন তো, কী হবে?

১. `change.sh` চলার মাঝখানে রাফির laptop-এর সংযোগ কেটে গেল। Network কোন অবস্থায় থাকবে?

::: details উত্তর
নির্ভর করে script কোথায় চলছিল। Laptop-এ চললে সেটি মাঝপথে মরবে, হয়তো `r2` নতুন আর `r1` পুরোনো। তাই এমন script চালাতে হয় **রাউটারে বা একটি স্থির server-এ**, `tmux`-এর ভেতরে, যেন আপনি কাটলেও সে শেষ করে। আর পরে `drift.sh` চালালে অর্ধেক-বসানো অবস্থা ধরা পড়বে।
:::

২. `drift.sh` রোজ শূন্য দেখায়। কোন জিনিসটি সে তবু ধরতে পারবে না?

::: details উত্তর
যা `rules.nft`-এ থাকে না: switch-এর দরজার ঘর, কারও হাতে যোগ করা route, `r1`-এ বসানো বাড়তি program, আর isp-র দিকের বদল। একটি চৌকিদার একটি দরজা দেখে। তাই পাশে `matrix`, যেটি ফলটি দেখে, settings নয়।
:::

## সাধারণ ভুল

১. **জরুরি বদলের কোনো ফেরার নিয়ম না থাকা।** আগুনের রাতে হাতে বদলানো চলবে। শর্ত একটি: পরদিন দুপুরের আগে সেটি কাগজে, নয়তো মোছা।

২. **শুধু "কী" লেখা, "কেন" নয়।** ছয় মাস পরে কেউ একটি অদ্ভুত নিয়ম দেখে ভাববেন ভুল, আর মুছবেন। `# recorder copies film at night, asked by Rina` একটি লাইন, অনেক রাতের দাম।

৩. **কাগজ একবার লিখে ভুলে যাওয়া।** পুরোনো কাগজ কাগজ না থাকার চেয়ে খারাপ, কারণ মানুষ সেটি বিশ্বাস করে। যে কাগজ থেকে network বানানো হয় (`company.plan`), শুধু সেটিই নিজে থেকে নতুন থাকে।

## পাঁচ লাইনে সারাংশ

- Drift: যা চলে আর যা লেখা, দুটির নীরব দূরত্ব; ধরা পড়ে restart-এর দিনে।
- File-টি ফাঁকা ঘরে তুলে চলতিটির সাথে মেলান, প্রতি রাতে।
- ঠিক পথটি ভুল পথের চেয়ে সহজ না হলে কেউ হাঁটবে না।
- বাড়তি যন্ত্র আগে, কাজেরটি পরে, পরীক্ষা, ফেল করলে নিজে ফেরত।
- হস্তান্তর শেষ তখন, যখন নতুন মানুষটি একা একটি রাউটার দাঁড় করাতে পারেন।

## নিজেকে যাচাই করুন

১. `verify.py`, `drift.sh`, `must.txt`: তিনটির প্রতিটি কোন দুটি জিনিস মেলায়?

::: details উত্তর
`verify.py`: নকশা আর network-এর **আচরণ**। `drift.sh`: file আর যন্ত্রের **settings**। `must.txt`: **দোকানের দরকার** আর network-এর আচরণ। চিরকুট ধরে দ্বিতীয়টি, ভুল নকশা ধরে তৃতীয়টি, ভুল বসানো ধরে প্রথমটি।
:::

২. আগে `r2`, পরে `r1`। উল্টো করলে কী হারাতাম?

::: details উত্তর
ভুল settings প্রথমে বসত কাজের রাউটারে। `r2` তখনো পুরোনো, তাই `r1` পড়ে গেলে সে সামলাত, সেটুকু ভালো। কিন্তু `r1` যদি **না পড়ে**, শুধু ভুল কাজ করে, `r2` দায়িত্ব নেয় না। বাড়তিটি আগে বদলালে ভুলের প্রথম ধাক্কা সেখানে লাগে, যেখানে কেউ দাঁড়িয়ে নেই।
:::

## হাতে-কলমে

`night.sh` লিখুন, প্রতি রাতের পাহারা, চারটি লাইন: প্রধান কি `r1`-ই, drift আছে কি না, দোকানের তালিকা মেলে কি না, আর অতিথিদের ঠিকানা ফুরিয়ে আসছে কি না (DHCP-র ৫০টির মধ্যে কয়টি গেছে)।

::: details সমাধান
```bash [night.sh]
. /etc/lab/lab.sh
say() { [ "$2" = "$3" ] && echo "ok     $1" || echo "LOOK   $1: $2"; }
say "the chief" "$(chief)" "r1 "
say "drifted routers" "$(bash drift.sh | grep -c DRIFTED)" 0
bad=0
while read -r who url want; do
  on $who curl -s -m 2 -o /dev/null $url </dev/null && got=yes || got=no
  [ $got = $want ] || bad=$((bad + 1))
done <must.txt
say "broken promises" $bad 0
used=$(cat /run/company/r?.leases | grep -c " 10\.47\.[45]\.")
[ $used -lt 40 ] && echo "ok     guests: $used of 100 addresses in use" || echo "LOOK   guests: $used of 100 addresses in use"
```

```bash
bash night.sh
on r2 nft insert rule ip company through accept
falls r1; waitchief r2
bash night.sh
```

```text [আউটপুট]
ok     the chief
ok     drifted routers
ok     broken promises
ok     guests: 1 of 100 addresses in use
LOOK   the chief: r2
LOOK   drifted routers: 2
LOOK   broken promises: 1
ok     guests: 1 of 100 addresses in use
```

দ্বিতীয়বার দেখুন কত কী একসাথে: প্রধান `r2`, দুজনের মধ্যেই অমিল (`r1`-এ তো কিছুই নেই, সে বন্ধ), আর একটি প্রতিশ্রুতি ভাঙা, কারণ `r2`-এ কেউ "সব চলবে" লিখেছে, আর অতিথি এখন database পায়। চিরকুটটি `r2`-এ বসে ছিল, `r1` সুস্থ থাকতে কেউ টের পেত না। শুধু drift-এর লাইনটি পেত।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চিরকুটটি দুবার মরল কেন?
- Drift মাপার কৌশলটি এক বাক্যে।
- `must.txt` নকশা থেকে আলাদা রাখি কেন?
- দেয়ালের কাগজে কী থাকবে না?

---

**পরের অধ্যায়:** [Interview: এক প্রশ্ন, পাঁচ গভীরতা](./interview-questions)
