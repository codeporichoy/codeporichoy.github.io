# ৪২. Orchestration ও Swarm: এক থেকে অনেক

> **এই অধ্যায় শেষে পারবেন:** Orchestration কেন লাগে তা বুঝে, Swarm-এ service চালাতে, বাড়াতে ও নিজে সারতে দেখতে।
>
> **আগে জানা দরকার:** [Production](./production), [Network](./networking)

## গল্প দিয়ে শুরু

একজন দারোয়ান একটি বাড়ি দেখে রাখতে পারে। পঞ্চাশটি বাড়ি, তিন পাড়া, রাতে কেউ অসুস্থ হলে বদলি, নতুন বাড়ি যোগ হলে লোক ভাগ? তখন দরকার একজন **প্রধান**, যে শুধু ফল জানে: "প্রতি গেটে দুজন থাকবে, সবসময়।" কে, কোথায়, তা সে নিজে মেলায়।

## সহজ করে ভাবুন: কী চাই, কীভাবে নয়

আপনি বলেন **desired state**: "web-এর ৩টি কপি চাই"। Orchestrator অনবরত দেখে এখন কয়টি আছে, কম হলে বানায়, বেশি হলে কমায়।

| শব্দ | মানে |
| --- | --- |
| Node | দলের একটি computer |
| Manager | প্রধান, সিদ্ধান্ত নেয় |
| Worker | কাজ করে |
| Service | "এই image, এত কপি" |
| Task | একটি কপি, মানে একটি container |

**Swarm** Docker-এর ভেতরেই আছে। বড় কাজে সবাই [Kubernetes](./docker-vs-k8s) নেয়, কিন্তু ধারণাগুলো একই, আর Swarm-এ শেখা অনেক সহজ।

## টার্মিনালে দেখি

### ১. দল গড়া

```bash
docker swarm init > /dev/null
docker node ls --format '{{.Hostname}}: {{.Status}}, {{.ManagerStatus}}'
docker swarm join-token worker -q | cut -c1-8
```

```text [আউটপুট]
lab: Ready, Leader
SWMTKN-1
```

অন্য computer-এ `docker swarm join --token ... <manager-ip>:2377` দিলে সে worker হয়। Node-দের মাঝে খোলা লাগে: ২৩৭৭/tcp, ৭৯৪৬/tcp+udp, ৪৭৮৯/udp, আর শুধু **নিজেদের মধ্যে**, internet-এ নয়।

### ২. প্রথম service

```bash
docker service create -q --name web --replicas 3 -p 8080:80 nginx:1.30-alpine > /dev/null
until [ "$(docker service ls --format '{{.Replicas}}')" = 3/3 ]; do sleep 1; done
docker service ls --format '{{.Name}}: {{.Mode}} {{.Replicas}}'
docker service ps web --format '{{.Name}}: {{.CurrentState}}' | cut -d' ' -f1,2 | sort
```

```text [আউটপুট]
web: replicated 3/3
web.1: Running
web.2: Running
web.3: Running
```

### ৩. নিজে সারা

একজনকে মেরে ফেলি:

```bash
docker rm -f $(docker ps -q --filter name=web.2) > /dev/null
sleep 1; docker service ls --format '{{.Replicas}}'
until [ "$(docker service ls --format '{{.Replicas}}')" = 3/3 ]; do sleep 1; done
docker service ls --format '{{.Replicas}}'
docker service ps web --filter name=web.2 --format '{{.Name}}: {{.DesiredState}}'
```

```text [আউটপুট]
2/3
3/3
web.2: Running
web.2: Shutdown
```

কেউ কিছু করেনি, তবু ৩টি আবার পূর্ণ। `Shutdown` সারিটি আগেরজনের স্মৃতি।

### ৪. বাড়ানো, কমানো

```bash
docker service scale -d web=5 > /dev/null
until [ "$(docker ps -q --filter name=web. | wc -l)" = 5 ]; do sleep 1; done; echo "five running"
docker service scale -d web=2 > /dev/null
until [ "$(docker ps -q --filter name=web. | wc -l)" = 2 ]; do sleep 1; done; echo "two running"
```

```text [আউটপুট]
five running
two running
```

### ৫. Overlay network ও ভাগাভাগি

```bash
docker network create -d overlay --attachable shop > /dev/null
docker service create -q --name api --network shop --replicas 3 alpine:3.24 \
  sh -c 'while true; do printf "HTTP/1.0 200 OK\r\n\r\n$(hostname)\n" | nc -l -p 80 > /dev/null; done' > /dev/null
until [ "$(docker service ls --filter name=api --format '{{.Replicas}}')" = 3/3 ]; do sleep 1; done; sleep 2
docker run --rm --network shop alpine:3.24 sh -c 'nslookup tasks.api 127.0.0.11 | grep -c "^Address: "; nslookup api 127.0.0.11 | grep -c "^Address: "'
```

```text [আউটপুট]
3
1
```

`overlay` network অনেক computer জুড়ে, যেন সবাই এক ঘরে। `api` নামটি দেয় একটি **ভার্চুয়াল IP** (১), যার পেছনে অনুরোধ ভাগ হয়। `tasks.api` দেয় প্রতিটি কপির IP (৩)।

আর `-p 8080:80` খোলে **সব node-এ**: যেখানেই ঢুকুন, ঠিক কপিতে পৌঁছায়। একে বলে **routing mesh**।

### ৬. প্রতি node-এ একটি, ভাগ করে বসানো

```bash
docker service create -q --name agent --mode global alpine:3.24 sleep 1000 > /dev/null; sleep 3
docker service ls --filter name=agent --format '{{.Mode}} {{.Replicas}}'
docker node update --label-add disk=ssd $(docker node ls -q) > /dev/null
docker service create -q -d --name fast --constraint node.labels.disk==ssd alpine:3.24 sleep 1000 > /dev/null
docker service create -q -d --name lost --constraint node.labels.disk==tape alpine:3.24 sleep 1000 > /dev/null; sleep 4
docker service ls --filter name=fast --filter name=lost --format '{{.Name}} {{.Replicas}}' | sort
docker service ps lost --no-trunc --format '{{.Error}}'
```

```text [আউটপুট]
global 1/1
fast 1/1
lost 0/1
"no suitable node (scheduling constraints not satisfied on 1 node)"
```

Monitoring বা log-এর হাতিয়ার `global`। `--constraint` বলে কোথায় বসবে।

## বলুন তো, কয়টি manager?

৩টি manager-এর একটি বন্ধ। দল চলবে? ৪টির মধ্যে ২টি বন্ধ হলে?

::: details উত্তর দেখুন
প্রথমটি চলবে: সিদ্ধান্তে **অর্ধেকের বেশি** লাগে, ৩-এর ২ আছে। দ্বিতীয়টি আটকাবে: ৪-এ লাগে ৩, আছে ২। তাই manager বিজোড় সংখ্যায়: ৩ বা ৫। চলন্ত container অবশ্য চলতেই থাকে, শুধু নতুন সিদ্ধান্ত হয় না।
:::

## সাধারণ ভুল

**১. ২টি manager।** একটির চেয়েও খারাপ: যেকোনো একটি গেলেই আটকায়।

**২. Swarm-এ `docker run`।** সেটি দলের বাইরে, মরলে কেউ দেখে না। `docker service create`।

**৩. Database `--replicas 3`।** তিনটি আলাদা ডেটা! Database-এর কপি আলাদা কৌশলে হয়। একটি কপি, নির্দিষ্ট node-এ।

## পাঁচ লাইনে সারাংশ

1. বলুন কী চাই, কীভাবে নয়।
2. Manager সিদ্ধান্ত, worker কাজ।
3. মরলে নিজে বদলি আসে।
4. Overlay সবাইকে এক ঘরে আনে।
5. Manager ৩ বা ৫টি।

## নিজেকে যাচাই করুন

**১. একটি computer-এ Swarm-এর লাভ আছে?**

::: details উত্তর
আছে: শূন্য-বিরতির update, rollback আর encrypted secret, Compose ফাইল দিয়েই।
:::

**২. Worker পুরো বন্ধ হলে?**

::: details উত্তর
তার কপিগুলো অন্য node-এ আবার তৈরি হয়। Volume কিন্তু সাথে যায় না।
:::

## হাতে-কলমে

`web`-কে "drain" করা node থেকে সরে যেতে দেখুন (এক node-এ সেটি কোথাও যেতে পারবে না), তারপর ফিরিয়ে আনুন।

::: details সমাধান
```bash
me=$(docker node ls -q)
docker node update --availability drain $me > /dev/null; sleep 5
docker service ls --filter name=web --format '{{.Replicas}}'
docker node update --availability active $me > /dev/null
until [ "$(docker service ls --filter name=web --format '{{.Replicas}}')" = 2/2 ]; do sleep 1; done; echo "back to 2/2"
docker swarm leave --force
```

```text [আউটপুট]
0/2
back to 2/2
Node left the swarm.
```
Server-এ update দেওয়ার আগে `drain`, পরে `active`।
:::

## রিভিশন

- Desired state কী?
- `api` আর `tasks.api`-এর পার্থক্য?
- Manager বিজোড় কেন?
