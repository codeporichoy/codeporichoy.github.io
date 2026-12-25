# ৩০. Container Security: ঘর তালা দেওয়া

> **এই অধ্যায় শেষে পারবেন:** Container-কে root ছাড়া, কম ক্ষমতায়, শুধু-পড়া অবস্থায় চালিয়ে ক্ষতির সীমা বাঁধতে।
>
> **আগে জানা দরকার:** [ভালো Dockerfile](./dockerfile-best-practices), [Network](./networking)

## গল্প দিয়ে শুরু

চোর জানালা ভেঙে একটি ঘরে ঢুকল। বাড়ি এক: সব ঘরের দরজা খোলা, আলমারিতে চাবি লাগানো, গ্যারাজে গাড়িও খোলা। বাড়ি দুই: ঘরটি তালাবন্ধ, ভেতরে শুধু একটি চেয়ার। চোর দুটিতেই **ঢুকেছে**, কিন্তু ক্ষতি আকাশ-পাতাল।

App-এ কোনোদিন ফাঁক থাকবে না, এমন কথা কেউ দিতে পারে না। প্রশ্ন হলো, ঢোকার পরে সে **কী পাবে**।

## সহজ করে ভাবুন: ছয়টি তালা

| তালা | Flag |
| --- | --- |
| root নয় | `--user`, `USER` |
| বাড়তি ক্ষমতা কাড়া | `--cap-drop ALL` |
| নতুন ক্ষমতা নেওয়া বন্ধ | `--security-opt no-new-privileges` |
| ফাইল শুধু পড়া যাবে | `--read-only` |
| সীমা | `-m`, `--cpus`, `--pids-limit` |
| আলাদা ঘর | `--internal` [network](./advanced-networking) |

## টার্মিনালে দেখি

### ১. Container-এর root কত বড় root?

```bash
docker run --rm alpine:3.24 id -u
mkdir vault && echo "bank papers" > vault/secret.txt && chmod 700 vault && chown -R root:root vault
docker run --rm -v "$PWD/vault":/v alpine:3.24 cat /v/secret.txt
docker run --rm --user 1000:1000 -v "$PWD/vault":/v alpine:3.24 cat /v/secret.txt
```

```text [আউটপুট]
0
bank papers
cat: can't open '/v/secret.txt': Permission denied
```

না বললে container-এর ভেতরে আপনি root, আর তা host-এর **একই** root (user id 0)। Folder শেয়ার করলে সব পড়তে-লিখতে পারে। `--user` দিতেই থামল।

### ২. Dockerfile-এ `USER`

```bash
cat > Dockerfile <<'END'
FROM python:3.14-slim
RUN useradd --system --uid 10001 --create-home app
WORKDIR /app
RUN mkdir data && chown app:app data
USER app
CMD ["sh", "-c", "id -un; touch data/ok && echo 'data: writable'; touch /app/x || true; touch /etc/x || true"]
END
docker build -q -t safe . > /dev/null && docker run --rm safe
```

```text [আউটপুট]
app
data: writable
touch: cannot touch '/app/x': Permission denied
touch: cannot touch '/etc/x': Permission denied
```

লেখার দরকার এমন folder-টুকুই শুধু app-এর নামে। কোডের folder-এ নিজের লেখার অধিকার থাকলে চোরও কোড বদলাতে পারে।

### ৩. Capability: root-এর ক্ষমতা টুকরো করা

```bash
docker run --rm alpine:3.24 sh -c 'chown nobody /tmp && echo "chown works"'
docker run --rm --cap-drop ALL alpine:3.24 sh -c 'chown nobody /tmp'
docker run --rm --cap-drop ALL --cap-add CHOWN alpine:3.24 sh -c 'chown nobody /tmp && echo "only chown is back"'
```

```text [আউটপুট]
chown works
chown: /tmp: Operation not permitted
only chown is back
```

`ALL` কেড়ে নিয়ে দরকারিটুকু ফেরত দিন। বেশিরভাগ web app-এর কিছুই লাগে না।

### ৪. শুধু-পড়া ফাইল

```bash
docker run --rm --read-only alpine:3.24 sh -c 'echo virus > /bin/evil'
docker run --rm --read-only --tmpfs /tmp alpine:3.24 sh -c 'echo cache > /tmp/ok && cat /tmp/ok'
```

```text [আউটপুট]
sh: can't create /bin/evil: Read-only file system
cache
```

চোর নিজের হাতিয়ার নামিয়ে রাখতে পারে না। সাময়িক ফাইলের জন্য `--tmpfs`।

### ৫. সব একসাথে, Compose-এ

```bash
cat > compose.yaml <<'END'
services:
  web:
    image: python:3.14-slim
    command: ["python", "-m", "http.server", "8000", "--directory", "/srv"]
    user: "10001:10001"
    read_only: true
    tmpfs: ["/tmp"]
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    pids_limit: 100
    mem_limit: 256m
    ports: ["127.0.0.1:8080:8000"]
END
docker compose up -d && sleep 2
curl -s -o /dev/null -w '%{http_code}\n' localhost:8080
docker compose exec web grep -E "CapEff|NoNewPrivs" /proc/1/status
docker compose down
```

```text [আউটপুট]
200
CapEff:	0000000000000000
NoNewPrivs:	1
```

`CapEff` সব শূন্য: কোনো ক্ষমতা নেই, তবু site চলছে।

### ৬. তিনটি জিনিস, যা প্রায় কখনো নয়

::: danger বাড়ির মাস্টার চাবি
- **`--privileged`:** প্রায় সব তালা খোলা, host-এর যন্ত্রও দেখা যায়
- **`-v /var/run/docker.sock:/var/run/docker.sock`:** ভেতর থেকে Docker চালানো যায়, মানে host-এর root
- **`-v /:/host`:** পুরো disk
:::

দ্বিতীয়টি নিরীহ দেখায়, তাই প্রমাণ:

```bash
docker run --rm -v /var/run/docker.sock:/s docker:29-cli docker -H unix:///s run --rm -v /root:/r alpine:3.24 sh -c 'touch /r/i-was-here'
ls /root/i-was-here && rm /root/i-was-here
```

```text [আউটপুট]
/root/i-was-here
```

Container-এর ভেতর থেকে host-এর `/root`-এ লেখা হয়ে গেল! Monitoring-এর মতো কোনো হাতিয়ার socket চাইলে, মাঝে একটি **socket proxy** বসান যা শুধু পড়ার অনুরোধ যেতে দেয়।

## বলুন তো, কোনটি বেশি বিপদ?

(ক) root হিসেবে চলা container, কোনো volume নেই। (খ) `nobody` হিসেবে চলা container, `docker.sock` পড়তে-লিখতে পারে।

::: details উত্তর দেখুন
(খ)। Socket হাতে থাকলে সে নতুন একটি privileged container চালিয়ে host-এর root হয়ে যায়। (ক)-তেও kernel-এর ফাঁক পেলে বিপদ, তবে তা অনেক কঠিন।
:::

## সাধারণ ভুল

**১. ৮০ port-এর জন্য root রাখা।** ভেতরে ৮০৮০-তে শুনুন, বাইরে `-p 80:8080`।

**২. `chmod 777` দিয়ে permission মেটানো।** সবাই লিখতে পারে। `chown` দিয়ে ঠিক মালিক দিন।

**৩. Security-র কারণে সব flag একসাথে, পরীক্ষা ছাড়া।** App ভাঙলে সব খুলে ফেলবেন। একটি করে যোগ করুন।

## পাঁচ লাইনে সারাংশ

1. ঢোকা ঠেকানোর সাথে ক্ষতির সীমাও বাঁধুন।
2. `USER` দিয়ে root ছাড়ুন।
3. `cap_drop: [ALL]`, `no-new-privileges`, `read_only`।
4. `docker.sock` মানে host-এর root।
5. একটি করে তালা, পরীক্ষা করতে করতে।

## নিজেকে যাচাই করুন

**১. `no-new-privileges` কী আটকায়?**

::: details উত্তর
ভেতরের কোনো program (যেমন `sudo`-র মতো setuid) দিয়ে নিজের ক্ষমতা বাড়ানো।
:::

**২. Docker নিজে থেকে কিছু আটকায়?**

::: details উত্তর
হ্যাঁ: seccomp দিয়ে বিপজ্জনক কিছু system call, কিছু distribution-এ AppArmor, আর বেশিরভাগ capability আগে থেকেই বাদ।
:::

## হাতে-কলমে

nginx-কে root ছাড়া, শুধু-পড়া অবস্থায় চালান। (ইঙ্গিত: `nginxinc/nginx-unprivileged` image আছে, কিন্তু সাধারণ `nginx` দিয়েই চেষ্টা করুন, নিজের config-এ port 8080।)

::: details সমাধান
```bash
cat > nginx.conf <<'END'
pid /tmp/nginx.pid;
events {}
http {
  client_body_temp_path /tmp/a; proxy_temp_path /tmp/b; fastcgi_temp_path /tmp/c; uwsgi_temp_path /tmp/d; scgi_temp_path /tmp/e;
  server { listen 8080; location / { return 200 "locked down and still serving\n"; } }
}
END
docker run -d --name ng --user 101:101 --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges \
  -p 8080:8080 -v "$PWD/nginx.conf":/etc/nginx/nginx.conf:ro nginx:1.30-alpine > /dev/null
sleep 1; curl -s localhost:8080
```

```text [আউটপুট]
locked down and still serving
```
:::

## রিভিশন

- ছয়টি তালা কী কী?
- `docker.sock` কেন মাস্টার চাবি?
- ৮০ port-এ কি root লাগে?
