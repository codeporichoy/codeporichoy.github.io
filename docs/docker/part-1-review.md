# 🛠 Part 1: Project ও Revision

Container চালানো, থামানো, ভেতরে দেখা, দরজা খোলা, setting দেওয়া: এখন যেকোনো তৈরি image আপনার হাতে।

## প্রজেক্ট: এক সন্ধ্যার database lab

কিছু install না করে, শুধু `docker run` দিয়ে:

1. একটি PostgreSQL চালান, শুধু নিজের computer থেকে খোলা
2. ভেতরে একটি টেবিল বানিয়ে দুটি সারি ঢোকান
3. Container থামিয়ে আবার চালু করে দেখুন সারিগুলো আছে কি না
4. একটি nginx চালান, তার পাতা বদলে সারির সংখ্যা লিখুন
5. সব পরিষ্কার করুন, কিছু যেন পড়ে না থাকে

::: details একটি সমাধান
```bash
docker run -d --name db -p 127.0.0.1:5432:5432 -e POSTGRES_PASSWORD=demo postgres:18-alpine > /dev/null
until docker exec db pg_isready -q -h localhost -U postgres; do sleep 1; done
sql() { docker exec db psql -U postgres -qAtc "$1"; }
sql "create table tea (name text, price int); insert into tea values ('milk', 15), ('lemon', 10)"

docker restart db > /dev/null
until docker exec db pg_isready -q -h localhost -U postgres; do sleep 1; done
sql "select * from tea order by price"

docker run -d --name web -p 8080:80 nginx:1.30-alpine > /dev/null
echo "<h1>$(sql 'select count(*) from tea') teas today</h1>" > index.html
docker cp -q index.html web:/usr/share/nginx/html/index.html
curl -s localhost:8080

docker rm -fv db web
docker ps -aq | wc -l
```

```text [আউটপুট]
lemon|10
milk|15
<h1>2 teas today</h1>
db
web
0
```
`-v` দিলে container-এর নামহীন volume-ও মোছে, postgres নিজে একটি বানায়।
:::

## মিশ্র প্রশ্ন

**১. `docker ps`-এ container নেই, অথচ এইমাত্র চালালাম।**

::: details উত্তর
কাজ শেষ বা ভুলে থেমে গেছে। `docker ps -a`, তারপর `docker logs নাম`। ([জীবনচক্র](./lifecycle))
:::

**২. Exit code 137।**

::: details উত্তর
SIGKILL: হয় memory শেষ, নয় `kill`, নয় `stop`-এ সময় পেরিয়েছে। `OOMKilled` দেখুন। ([জীবনচক্র](./lifecycle))
:::

**৩. `-p 3000:3000` দিয়েছি, browser খালি।**

::: details উত্তর
App ভেতরে `127.0.0.1`-এ শুনছে, `0.0.0.0` চাই। ([Port](./ports))
:::

**৪. Server-এ `ufw` দিয়ে ৫৪৩২ বন্ধ, তবু বাইরে থেকে খোলে!**

::: details উত্তর
Docker-এর `-p` firewall পাশ কাটায়। `127.0.0.1:5432:5432`, বা `-p` বাদ। ([Port](./ports))
:::

**৫. ১০টি image, প্রতিটি ২০০ MB। Disk-এ কি ২ GB?**

::: details উত্তর
কম, একই layer একবারই থাকে। ([Image](./images))
:::
