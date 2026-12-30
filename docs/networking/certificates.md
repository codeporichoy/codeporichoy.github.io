# ২৮. Certificate: পরিচয়পত্রে সই কার

> **এই অধ্যায় শেষে পারবেন:** একটি website-এর পরিচয়পত্র বাইরে থেকে খুলে পড়তে, পাঁচ রকম certificate error-এর প্রতিটির আলাদা কারণ বলতে, আর "browser-এ খোলে, app-এ খোলে না" ও "renew করেছি, তবু মেয়াদ শেষ" রহস্য দুটি ভাঙতে।
>
> **আগে জানা দরকার:** [TLS](./tls)

## ঘটনাটি: Browser-এ খোলে, app-এ খোলে না

রবিবার রাতে রাফি website-এর certificate নতুন করলেন, পুরোনোটির মেয়াদ শেষ হয়ে আসছিল। নতুন file বসালেন, নিজের laptop-এর browser-এ খুললেন, তালার চিহ্ন আছে। ঘুমাতে গেলেন।

সোমবার সকালে তিন জায়গা থেকে নালিশ:

- ওয়েটারদের tablet-এর অর্ডার program বলছে `certificate verify failed`।
- Payment কোম্পানি জানাল, "টাকা জমার খবর আপনার website-এ পাঠাতে পারছি না"।
- কয়েকজন ক্রেতার পুরোনো phone-এ লাল সতর্কবার্তা।

রাফি আবার নিজের browser-এ দেখলেন। তালা আছে, পাতা খোলে। বন্ধুর laptop-এ দেখলেন, খোলে। তাই তিনি প্রথমে tablet-কে সন্দেহ করলেন, তারপর payment কোম্পানিকে। দুজনেই অবশ্য ঠিক ছিল। **ভুল দেখাচ্ছিল browser।**

## সহজ উপমা: চেনা মানুষের সই

অচেনা একজন এসে বললেন, "আমি রিনার দোকানের লোক।" প্রমাণ? একটি কাগজ দেখালেন, তাতে তাঁর নাম, আর নিচে ওয়ার্ড কাউন্সিলরের সই। কিন্তু আপনি তো কাউন্সিলরকেও চেনেন না! তখন তিনি **দ্বিতীয়** একটি কাগজ দিলেন: কাউন্সিলরের নিয়োগপত্র, তাতে মেয়রের সই। মেয়রকে আপনি চেনেন, তাঁর সই কেমন তা আপনার খাতায় আগে থেকে আছে। এবার আপনি বিশ্বাস করলেন।

দেখুন কী ঘটল। আপনি দোকানের লোককে চিনতেন না, কাউন্সিলরকেও না। কিন্তু প্রতিটি কাগজে **ওপরের জনের সই** ছিল, আর শেষ সইটি আপনার চেনা। এই সারিটির নাম **chain of trust**।

- দোকানের লোকের কাগজ: website-এর **certificate**।
- কাউন্সিলর: **intermediate CA**। CA মানে certificate authority, সই করার প্রতিষ্ঠান।
- মেয়র: **root CA**। এঁদের তালিকা আপনার operating system বা browser-এর সাথেই আসে।

মেয়র নিজে সবার কাগজে সই করেন না কেন? তাঁর সইয়ের ছাপটি এত দামি যে সেটি সিন্দুকে থাকে, বছরে দু-একবার বেরোয়। কোনো কাউন্সিলরের ছাপ চুরি গেলে শুধু তাঁকে বাতিল করলেই চলে।

## ল্যাবে: পরিচয়পত্র খুলে পড়ি

এই ল্যাবে website-এর কাগজে সই করেছে `Practice Issuing CA 1`, আর তার কাগজে `Practice Lab CA`:

```bash
lab certs
look() { on laptop openssl s_client -connect rinacafe.example:443 -servername rinacafe.example < /dev/null 2> /dev/null; }
look | openssl x509 -noout -subject -issuer -dates -ext subjectAltName
```

```text [নমুনা আউটপুট]
the shop. Its certificate is /etc/certs/site.crt, signed by Practice Issuing CA 1, which is signed by Practice Lab CA.
subject=CN=rinacafe.example
issuer=CN=Practice Issuing CA 1
notBefore=Oct 31 11:37:38 2026 GMT
notAfter=Jan 29 11:37:38 2027 GMT
X509v3 Subject Alternative Name:
    DNS:rinacafe.example, DNS:www.rinacafe.example
```

`look` website-এর সাথে তালার আলাপ করে তার কাগজটি আনল, আর `openssl x509` সেটি মানুষের ভাষায় খুলে দিল। পাঁচটি ঘর:

- `subject`: কার কাগজ।
- `issuer`: কার **সই**।
- `notBefore`, `notAfter`: কবে থেকে কবে পর্যন্ত চলবে।
- `Subject Alternative Name`: ঠিক কোন কোন **নামের** জন্য। Browser নাম মেলায় এই তালিকা থেকেই, `subject` থেকে নয়।

Server কিন্তু একটি নয়, দুটি কাগজ দিয়েছে:

```bash
look | grep -E "^ [0-9] s:|^   i:"
```

```text [আউটপুট]
 0 s:CN=rinacafe.example
   i:CN=Practice Issuing CA 1
 1 s:CN=Practice Issuing CA 1
   i:CN=Practice Lab CA
```

`s` মানে subject, `i` মানে issuer। ০ নম্বর কাগজের নিচের সই আর ১ নম্বর কাগজের নাম একই। সিঁড়ির ধাপের মতো। ১ নম্বরের সই `Practice Lab CA`-র, আর তাকে laptop আগে থেকে চেনে, তাই server সেই কাগজটি আর দেয় না। দিলেও লাভ নেই: যাকে চিনি না সে নিজের পরিচয় নিজে দিলে কিছু প্রমাণ হয় না।

Laptop কতজন "মেয়র"-কে চেনে?

```bash
on laptop python3 -c 'import ssl; print(len(ssl.create_default_context().get_ca_certs()), "authorities are trusted here")'
```

```text [নমুনা আউটপুট]
149 authorities are trusted here
```

এদের **যে কেউ** পৃথিবীর যেকোনো নামের জন্য সই করতে পারে। তাই এরা কড়া নজরদারিতে থাকে, আর প্রতিটি certificate একটি খোলা খাতায় (Certificate Transparency) লেখা হয়। আপনার নামে কে কবে certificate নিয়েছে, `crt.sh` নামের site-এ গিয়ে আজই দেখতে পারেন।

## পাঁচ রকম ভুল, পাঁচ রকম কথা

ল্যাবে একটি সাহায্যকারী আছে, `issue <নামগুলো> <কত দিন পর থেকে> <কত দিন পর পর্যন্ত>`। সে নতুন কাগজ বানিয়ে `site.crt`-এ রাখে। আর `cat ... >>` দিয়ে আমরা নিচে intermediate-এর কাগজটি জুড়ে দিই। একে একে চারটি ভাঙা কাগজ বসাই:

```bash
serve() { cat /etc/certs/issuer.crt >> /etc/certs/site.crt; on web nginx -c /etc/lab/nginx.conf -s reload 2> /dev/null; sleep 0.4; }
visit() { on laptop curl -sS https://$1/ 2>&1 | head -1; }
echo "-- ended yesterday";   issue rinacafe.example -90 -1;     serve; visit rinacafe.example
echo "-- starts tomorrow";   issue rinacafe.example 1 90;       serve; visit rinacafe.example
echo "-- only for www";      issue www.rinacafe.example 0 90;   serve; visit rinacafe.example
echo "-- signed by itself"
openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=rinacafe.example" -addext "subjectAltName=DNS:rinacafe.example" -keyout /etc/certs/site.key -out /etc/certs/site.crt 2> /dev/null
serve; visit rinacafe.example
```

```text [আউটপুট]
-- ended yesterday
curl: (60) SSL certificate problem: certificate has expired
-- starts tomorrow
curl: (60) SSL certificate problem: certificate is not yet valid
-- only for www
curl: (60) SSL: no alternative certificate subject name matches target hostname 'rinacafe.example'
-- signed by itself
curl: (60) SSL certificate problem: self-signed certificate
```

প্রতিটি বাক্য আলাদা, আর প্রতিটির সারাইও আলাদা:

| Error | মানে | কোথায় হাত দেবেন |
| --- | --- | --- |
| `has expired` | মেয়াদ শেষ | Renew, তারপর reload |
| `is not yet valid` | মেয়াদ শুরু হয়নি | প্রায় সব সময় **client-এর ঘড়ি** পিছিয়ে আছে |
| `no alternative certificate subject name` | এই নাম কাগজে নেই | নামটি যোগ করে নতুন কাগজ |
| `self-signed certificate` | নিজের সই | হয় ভুল কাগজ, নয় [মাঝখানে কেউ](./tls) |
| `unable to get local issuer certificate` | সইটি কার, চিনতে পারছি না | সিঁড়ির মাঝের ধাপ নেই, এক্ষুনি দেখব |

দ্বিতীয়টি নিয়ে একটি কথা। দোকানের পুরোনো tablet-এর battery একেবারে শেষ হলে ঘড়ি ফিরে যায় ২০২০ সালে। তখন **পৃথিবীর সব** website-এই এই error। একটি যন্ত্রে সব site লাল হলে আগে তার তারিখ দেখুন।

## রহস্যের সমাধান: হারানো দ্বিতীয় কাগজ

রাফি কী করেছিলেন? CA তাঁকে দুটি file দিয়েছিল: `cert.pem` আর `fullchain.pem`। তিনি বসিয়েছেন প্রথমটি:

```bash
issue rinacafe.example,www.rinacafe.example 0 90
on web nginx -c /etc/lab/nginx.conf -s reload 2> /dev/null; sleep 0.4
look | grep -E "^ [0-9] s:|^   i:|Verification error"
visit rinacafe.example
```

```text [আউটপুট]
 0 s:CN=rinacafe.example
   i:CN=Practice Issuing CA 1
Verification error: unable to verify the first certificate
curl: (60) SSL certificate problem: unable to get local issuer certificate
```

একটিমাত্র কাগজ। Laptop দেখল, সই করেছেন কাউন্সিলর `Practice Issuing CA 1`। কাউন্সিলরকে সে চেনে না, আর নিয়োগপত্রটি সাথে দেওয়া হয়নি। তাই `unable to get local issuer certificate`।

তাহলে রাফির browser-এ খুলল কেন? কারণ browser-রা অতিরিক্ত সাহায্য করে। কেউ কেউ অন্য site ঘোরার সময় দেখা মাঝের কাগজগুলো **মনে রাখে**, কেউ আবার হারানো কাগজটি নিজেই নামিয়ে আনে (certificate-এর ভেতরে লেখা থাকে কোথায় পাওয়া যাবে)। কে কোনটি করে তা browser থেকে browser-এ আলাদা। `curl`, Python, payment কোম্পানির server, পুরোনো phone, এরা সেই বাড়তি কষ্ট করে না। আর নিয়ম অনুযায়ী তারাই ঠিক: পুরো সিঁড়ি দেওয়ার দায়িত্ব **server-এর**। (আমাদের ল্যাবে browser নেই, তাই এটুকু মুখের কথা হিসেবেই নিন।)

সারাই এক লাইনের: দ্বিতীয় কাগজটি জুড়ে দেওয়া, অর্থাৎ `fullchain.pem` ব্যবহার করা।

```bash
serve
look | grep -cE "^ [0-9] s:"
visit rinacafe.example
```

```text [আউটপুট]
2
<h1>Rina Cafe</h1>
```

শিক্ষাটি এই অধ্যায়ের সবচেয়ে দামি: **certificate browser দিয়ে পরীক্ষা করবেন না। `curl` বা `openssl` দিয়ে করুন**, যে আপনাকে দয়া করে না।

## দ্বিতীয় রহস্য: renew হয়েছে, তবু মেয়াদ শেষ

তিন মাস পরের কথা। এবার renew হয় নিজে নিজে, প্রতি রাতে একটি script দেখে নেয়। তবু এক সকালে লাল পাতা: `certificate has expired`। রাফি server-এ file খুলে দেখলেন, নতুন, আরও ৮৯ দিন আছে। তাহলে?

```bash
echo "in the file:     $(openssl x509 -noout -enddate -in /etc/certs/site.crt)"
issue rinacafe.example,www.rinacafe.example 0 200; cat /etc/certs/issuer.crt >> /etc/certs/site.crt
echo "the new file:    $(openssl x509 -noout -enddate -in /etc/certs/site.crt)"
echo "visitors still get: $(look | openssl x509 -noout -enddate)"
```

```text [নমুনা আউটপুট]
in the file:     notAfter=Mar 30 11:37:41 2027 GMT
the new file:    notAfter=Jul 18 11:37:43 2027 GMT
visitors still get: notAfter=Mar 30 11:37:41 2027 GMT
```

File বদলেছে, কিন্তু অতিথিরা পাচ্ছেন পুরোনোটি। nginx কাগজটি পড়ে **চালু হওয়ার সময়**, তারপর স্মৃতি থেকেই দেখায়। File নতুন হলো কি না সে ফিরে তাকায় না। Script renew করেছে, কিন্তু nginx-কে কেউ বলেনি।

```bash
on web nginx -c /etc/lab/nginx.conf -s reload 2> /dev/null; sleep 0.4
echo "after a reload:     $(look | openssl x509 -noout -enddate)"
```

```text [নমুনা আউটপুট]
after a reload:     notAfter=Jul 18 11:37:43 2027 GMT
```

তাই renew-এর script-এ শেষ কাজ হতে হবে reload (`certbot`-এ এর নাম `--deploy-hook`)। আর নজরদারি করতে হবে **বাইরে থেকে**, অতিথিরা যা পান তা দেখে, file দেখে নয়।

## কাগজ কে দেয়, কীভাবে?

আপনি কোনো CA-কে গিয়ে বললেন, "আমি `rinacafe.example`-এর মালিক।" সে বিশ্বাস করবে কেন? **Let's Encrypt**-এর মতো প্রতিষ্ঠান বিনা টাকায়, যন্ত্রের মাধ্যমে যাচাই করে (নিয়মটির নাম ACME):

- **HTTP-01:** "এই এলোমেলো কথাটি আপনার website-এর এই ঠিকানায় রাখুন, আমি গিয়ে দেখব।" Port ৮০ খোলা থাকতে হয়।
- **DNS-01:** "এই কথাটি আপনার DNS-এ একটি `TXT` record-এ লিখুন।" Website চালু না থাকলেও চলে, আর `*.rinacafe.example`-এর মতো **wildcard** শুধু এভাবেই পাওয়া যায়।

অর্থাৎ প্রমাণ একটাই: নামটি আপনার **নিয়ন্ত্রণে**। তাই যে আপনার DNS দখল করতে পারে, সে আপনার নামে বৈধ certificate-ও নিতে পারে। Registrar-এর account-এ দুই ধাপের login তাই বিলাসিতা নয়।

মেয়াদ কত? [সব CA মিলে ঠিক করেছে](https://cabforum.org/2025/04/11/ballot-sc081v3-introduce-schedule-of-reducing-validity-and-data-reuse-periods/), সর্বোচ্চ মেয়াদ ধাপে ধাপে কমবে: ২০২৬-এর মার্চ থেকে ২০০ দিন, ২০২৭-এর মার্চ থেকে ১০০, ২০২৯-এর মার্চ থেকে ৪৭। Let's Encrypt এতদিন দিত ৯০ দিন, [২০২৭-এর ফেব্রুয়ারি থেকে দেবে ৬৪, আর ২০২৮-এর ফেব্রুয়ারি থেকে ৪৫](https://letsencrypt.org/2025/12/02/from-90-to-45.html)। হাতে renew করার দিন শেষ, এখনই যন্ত্রকে শেখান। আর আপনার script-এ যদি "৬০ দিন পর পর renew" লেখা থাকে, সেটি একদিন মেয়াদ **ফুরানোর পরে** জাগবে। লিখুন "মেয়াদের তিন ভাগের এক ভাগ বাকি থাকতে"।

## বলুন তো?

(ক) `*.rinacafe.example` certificate দিয়ে কোনগুলো চলবে: `www.rinacafe.example`, `rinacafe.example`, `api.ctg.rinacafe.example`?
(খ) `cert.pem`-ই বসানো, তবু বন্ধুর নতুন কেনা laptop-এর browser-এ খোলে। তাহলে কি নিশ্চিন্ত?
(গ) Certificate-এর file (`site.crt`) ভুল করে GitHub-এ চলে গেছে। বিপদ?

::: details উত্তর দেখুন
**(ক)** শুধু প্রথমটি। তারকা ঠিক **একটি** ধাপের বদলে বসে, আর শূন্য ধাপের বদলেও নয়। তাই মূল নামটি আলাদা করে লিখতে হয়, আর `api.ctg` লাগে `*.ctg.rinacafe.example`।

**(খ)** না। সেই browser হয়তো একই CA-র অন্য site দেখেছে, বা নিজেই কাগজটি নামিয়েছে। Tablet আর payment-এর server সেই সুযোগ পাবে না।

**(গ)** Certificate-এ কোনো গোপন কথা নেই, সেটি তো প্রতিটি অতিথিকেই দেওয়া হয়। কিন্তু **`site.key`** গেলে সর্বনাশ: যার হাতে key, সে-ই "রিনা"। তখন সঙ্গে সঙ্গে নতুন key দিয়ে নতুন certificate নিন, আর পুরোনোটি বাতিল (revoke) করান।
:::

## সাধারণ ভুল

**১. `cert.pem` আর `fullchain.pem` গুলিয়ে ফেলা।** Server-এ সব সময় fullchain। ক্রমও জরুরি: প্রথমে নিজের কাগজ, তারপর ওপরের জনেরটি।

**২. Renew-কে কাজ শেষ ভাবা।** কাজ শেষ হয় যখন **বাইরে থেকে** নতুন তারিখ দেখা যায়। যতগুলো দরজা (load balancer, CDN, দ্বিতীয় server), ততগুলোতে আলাদা করে দেখুন।

**৩. ভুল নামে পরীক্ষা করা।** `curl https://198.51.100.80/` দিলে নাম মেলে না বলে error আসবেই, সেটি certificate-এর দোষ নয়। নতুন server-এ DNS বদলানোর **আগেই** পরীক্ষা করতে চাইলে: `curl --resolve rinacafe.example:443:<নতুন IP> https://rinacafe.example/`। নামও ঠিক থাকে, ঠিকানাও আপনার পছন্দের।

## পাঁচ লাইনে সারাংশ

1. Certificate একটি কাগজ: কোন নাম, কত দিন, কার সই। বিশ্বাস আসে সিঁড়ি বেয়ে চেনা root পর্যন্ত।
2. মাঝের কাগজ (intermediate) দেওয়ার দায়িত্ব server-এর; না দিলে browser মাফ করে, অন্যরা করে না।
3. Error-এর বাক্যটিই কারণ বলে: মেয়াদ, ঘড়ি, নাম, নিজের সই, নাকি হারানো ধাপ।
4. File বদলালেই হয় না, server-কে reload করতে হয়।
5. Renew যন্ত্রের হাতে দিন, আর মেয়াদ পাহারা দিন বাইরে থেকে।

## নিজেকে যাচাই করুন

**১. `curl https://rinacafe.example` চলে, কিন্তু `curl https://www.rinacafe.example` বলে `no alternative certificate subject name matches`। অথচ `www` DNS-এ আছে, website-ও একই। কী করবেন?**

::: details উত্তর
কাগজের নামের তালিকায় `www` নেই। দুটি নামই লিখে নতুন certificate নিতে হবে। `www` থেকে মূল নামে redirect বসিয়ে এটি এড়ানো যায় না: redirect একটি HTTP উত্তর, আর HTTP শুরু হয় তালার আলাপ **শেষ** হওয়ার পর। তালাতেই আটকে গেলে redirect আর বলার সুযোগ হয় না।
:::

**২. রাত ৩টায় সব ভেতরের service একসাথে `certificate has expired` দিয়ে মরল। বাইরের website ঠিক আছে, তার certificate নতুন। কোথায় তাকাবেন?**

::: details উত্তর
ভেতরের service-গুলো নিজেদের মধ্যে যে certificate দেখায়, সেগুলো সাধারণত কোম্পানির নিজস্ব CA-র সই করা। "সব একসাথে" মানে কোনো একটি service-এর কাগজ নয়, **সিঁড়ির ওপরের ধাপের**, মানে ওই ভেতরের root বা intermediate-এর মেয়াদ শেষ। কেউ পাঁচ বছর আগে বানিয়ে ভুলে গেছেন। `openssl s_client -showcerts` দিয়ে সিঁড়ির প্রতিটি কাগজের তারিখ দেখুন।
:::

## হাতে-কলমে

একটি পাহারাদার লিখুন: নামের তালিকা নেবে, বাইরে থেকে প্রতিটির certificate দেখে বলবে কত দিন বাকি, ২১ দিনের কম হলে `RENEW NOW`, আর যাচাইয়ে আটকালে কারণটি। একটি ভালো আর একটি ভাঙা site-এ চালিয়ে দেখান।

::: details সমাধান
```python [guard.py]
import socket
import ssl
import sys
import time


def days_left(name):
    with socket.create_connection((name, 443), timeout=5) as line:
        with ssl.create_default_context().wrap_socket(line, server_hostname=name) as locked:
            end = ssl.cert_time_to_seconds(locked.getpeercert()["notAfter"])
    return int((end - time.time()) / 86400)


trouble = False
for name in sys.argv[1:]:
    try:
        left = days_left(name)
        report = f"{left} days left" + ("  RENEW NOW" if left < 21 else "")
        trouble |= left < 21
    except ssl.SSLCertVerificationError as error:
        report, trouble = f"BROKEN: {error.verify_message}", True
    except OSError as error:
        report, trouble = f"cannot reach it: {error}", True
    print(f"{name:24} {report}")
sys.exit(trouble)
```

```bash
issue rinacafe.example 0 12; serve
on laptop python3 guard.py rinacafe.example www.rinacafe.example; echo "exit code: $?"
```

```text [আউটপুট]
rinacafe.example         11 days left  RENEW NOW
www.rinacafe.example     BROKEN: Hostname mismatch, certificate is not valid for 'www.rinacafe.example'.
exit code: 1
```

প্রথমটি চলছে কিন্তু সময় ফুরিয়ে আসছে, দ্বিতীয়টির নাম কাগজে নেই। Exit code ১ বলে এটি প্রতি সকালে cron বা CI-তে বসালে সমস্যা হলেই নিজে জানাবে। আর লক্ষ করুন, এটি server-এর ভেতরের file দেখে না, **একজন অপরিচিত অতিথির মতো** বাইরে থেকে দেখে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রাফির browser-এ খুলল, tablet-এ খুলল না কেন?
- একটি যন্ত্রে সব site-এ certificate error এলে প্রথমে কী দেখবেন?
- Renew হওয়ার পরেও অতিথিরা পুরোনো কাগজ পান কীভাবে?
- CA কীভাবে যাচাই করে যে নামটি আপনার?

---

**পরের অধ্যায়:** [Reverse proxy: সামনের মানুষটি](./reverse-proxy)
