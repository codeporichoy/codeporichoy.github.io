# 🛠 Part 8: Project ও Revision

পর্দার পেছনটা দেখেছেন, আর একটি থেকে অনেক container-এর পথও।

## প্রজেক্ট: একই app, তিন বাহনে

একটি ছোট app (নিজের image, `/` পাতায় version দেখায়) নিয়ে:

1. Compose-এ চালান
2. Swarm-এ ৩ কপি, বিরতি ছাড়া update দিন
3. `kind`-এ একই কাজ করুন
4. এক পাতায় লিখুন: কোনটিতে কত সময় লাগল, কী সহজ, কী কঠিন, আর আপনার team-এর জন্য কোনটি

::: details ১ ও ২-এর একটি সমাধান
```bash
docker swarm init > /dev/null
mkdir ride && cd ride
for v in 1 2; do printf "FROM nginx:1.30-alpine\nRUN echo v$v > /usr/share/nginx/html/index.html\nHEALTHCHECK --interval=1s CMD wget -q --spider http://127.0.0.1/ || exit 1\n" | docker build -q -t ride:$v - > /dev/null; done
cat > compose.yaml <<'END'
services:
  web:
    image: ride:${V:-1}
    ports: ["${PORT:-8080}:80"]
    deploy:
      replicas: ${N:-1}
      update_config: { order: start-first, failure_action: rollback }
END
echo "compose:"; docker compose up -d --wait 2> /dev/null && curl -s localhost:8080 && docker compose down 2> /dev/null

echo "swarm:"
export PORT=8081 N=3
docker stack deploy --detach=false --resolve-image never -c compose.yaml ride > /dev/null 2>&1
curl -s localhost:8081
V=2 docker stack deploy --detach=false --resolve-image never -c compose.yaml ride > /dev/null 2>&1
curl -s localhost:8081; docker stack services ride --format '{{.Replicas}}'
docker stack rm ride > /dev/null 2>&1; docker swarm leave --force > /dev/null
```

```text [আউটপুট]
compose:
v1
swarm:
v1
v2
3/3
```
একই `compose.yaml`, দুই বাহন! (Compose জানায় `update_config` শুধু Swarm-এর, ওই সতর্কবার্তাটি এখানে লুকানো।)
:::

## মিশ্র প্রশ্ন

**১. Container কি VM?**

::: details উত্তর
না: host-এর kernel-এ চলা process, namespace আর cgroup দিয়ে আলাদা। ([ভেতরের কথা](./architecture))
:::

**২. Kubernetes "Docker বাদ দিয়েছে"। আমার image?**

::: details উত্তর
চলবে, OCI image। ([Podman ও অন্যরা](./alternatives))
:::

**৩. Swarm-এ Postgres `replicas: 3` দেব?**

::: details উত্তর
না, তিনটি আলাদা ডেটা। একটি কপি, নির্দিষ্ট node-এ, বা managed। ([Swarm](./swarm-basics))
:::

**৪. Update-এর মাঝে দুই version একসাথে। সমস্যা?**

::: details উত্তর
Database-এর বদল দুটির সাথেই মিলতে হবে। আগে যোগ, পরের release-এ মোছা। ([Stack](./swarm-stack))
:::

**৫. ছোট team, এক server। Kubernetes?**

::: details উত্তর
না, Compose। ([Kubernetes](./docker-vs-k8s))
:::
