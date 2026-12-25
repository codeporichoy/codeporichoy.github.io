# ৪৪. Kubernetes: কখন, আর প্রথম পা

> **এই অধ্যায় শেষে পারবেন:** Compose, Swarm, না Kubernetes বাছতে, আর নিজের Compose app-টি Kubernetes-এ তুলতে।
>
> **আগে জানা দরকার:** [Swarm](./swarm-basics), [Stack](./swarm-stack)

## গল্প দিয়ে শুরু

"সবাই Kubernetes চালায়, আমাদেরও লাগবে।" তিনজনের team, একটি app, দিনে ২০০ জন দর্শক। তিন মাস গেল cluster সামলাতে, app-এ নতুন কিছু এলো না। পাড়ার মুদি দোকানের জন্য কেউ **সমুদ্রবন্দর** বানায় না। কিন্তু যার সত্যিই হাজার container, তার বন্দর ছাড়া চলেও না।

## সহজ করে ভাবুন: বাহন বাছা

| | Compose | Swarm | Kubernetes |
| --- | --- | --- | --- |
| কেমন | সাইকেল | গাড়ি | মালবাহী জাহাজ |
| কয়টি server | ১ | কয়েকটি | কয়েকটি থেকে হাজার |
| শিখতে | এক দিন | এক সপ্তাহ | কয়েক মাস |
| চাপে নিজে বাড়া | না | না (হাতে) | হ্যাঁ |
| চারপাশের হাতিয়ার | কম | কম | বিশাল |
| চাকরির বাজার | সবখানে | কম | অনেক |

```mermaid
graph TD
    A{"এক server-এ ধরে, আর কয়েক মিনিট বন্ধ থাকলে চলে?"} -- "হ্যাঁ" --> C["Compose"]
    A -- "না" --> B{"Kubernetes জানা লোক আছে, বা managed সেবা নেবেন?"}
    B -- "হ্যাঁ" --> K["Kubernetes (EKS, GKE, AKS)"]
    B -- "না" --> S["Swarm, বা Cloud Run-এর মতো সেবা"]
```

## টার্মিনালে দেখি

### ১. শব্দ মেলানো

| Compose/Swarm | Kubernetes |
| --- | --- |
| container | **Pod** (এক বা কয়েকটি container, একসাথে বাঁধা) |
| service + replicas | **Deployment** |
| service-এর নাম ও DNS | **Service** |
| `ports`, proxy | **Ingress** বা Gateway |
| config, secret | ConfigMap, Secret |
| volume | PersistentVolumeClaim |
| node, manager | node, control plane |

### ২. নিজের computer-এ একটি cluster

যেকোনো একটি:

- **Docker Desktop:** Settings → Kubernetes → Enable
- **kind:** Kubernetes, Docker container-এর ভেতরে

```bash [চালাবেন না]
kind create cluster
kubectl get nodes
```

- **k3d / k3s, minikube:** একই রকম, হালকা

### ৩. প্রথম Deployment ও Service

`shop.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 3
  selector:
    matchLabels: { app: web }
  template:
    metadata:
      labels: { app: web }
    spec:
      containers:
        - name: web
          image: nginx:1.30-alpine
          ports:
            - containerPort: 80
          readinessProbe:
            httpGet: { path: /, port: 80 }
          resources:
            requests: { cpu: 50m, memory: 32Mi }
            limits: { memory: 64Mi }
---
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector: { app: web }
  ports:
    - port: 80
```

```bash [চালাবেন না]
kubectl apply -f shop.yaml
kubectl get pods
kubectl port-forward service/web 8080:80     # localhost:8080
kubectl delete pod -l app=web --wait=false   # নিজে আবার তৈরি হয়
kubectl scale deployment web --replicas=5
kubectl set image deployment/web web=nginx:1.31-alpine
kubectl rollout undo deployment/web          # আগেরটিতে
```

`selector`-এর label আর Pod-এর label মিলতে হবে, না মিললে Service কাউকে পায় না। নতুনদের এক নম্বর ধাঁধা।

`rollout undo` শুধু cluster-এ ফেরায়, আপনার `shop.yaml` নতুনটিই থাকে। ফাইলটিও ঠিক করুন, নইলে পরের `apply`-তে ভাঙা version ফিরে আসবে।

### ৪. নিজের image cluster-এ

`kind`-এর cluster আপনার computer-এর image দেখে না:

```bash [চালাবেন না]
docker build -t shop:1.0 .
kind load docker-image shop:1.0
```

Tag `latest` হলে Kubernetes সবসময় registry থেকে নামাতে চায়, তাই পূর্ণ tag দিন।

### ৫. Compose থেকে বদলানো: Kompose

```bash [চালাবেন না]
kompose convert -f compose.yaml -o k8s/
kubectl apply -f k8s/
```

(একই নামের Deployment আগে থেকে থাকলে `field is immutable` আসে, আগেরটি `kubectl delete -f shop.yaml` দিয়ে মুছুন।)

শুরু হিসেবে ভালো, শেষ নয়। হাতে দেখতে হয়: health check, resource সীমা, Secret (শুধু base64, ঢাকা নয়!), Ingress, আর volume-এর আকার। `build:` ও `depends_on`-এর শর্ত বদলায় না।

বারবার একই YAML, ছোট পার্থক্যসহ? **Kustomize** (`kubectl apply -k`) বা **Helm** (package-এর মতো)।

### ৬. Container হিসেবে আপনি আগে থেকেই তৈরি

Kubernetes-এ যাওয়ার আগে যা চাই, তার বেশিরভাগ এই বইয়েই শিখেছেন:

- [root নয়](./security-basics), port ১০২৪-এর উপরে
- [Health check](./healthchecks)-এর পাতা
- SIGTERM পেলে [গুছিয়ে থামা](./lifecycle)
- [stdout-এ log](./container-logs)
- Setting [env](./env-vars) থেকে, ডেটা container-এর বাইরে

## বলুন তো, কোনটি নেবেন?

একটি online দোকান, ৪ জন developer, একটি server-এ ৪০% চাপ, রাতে ২ মিনিট বন্ধ থাকলে সমস্যা নেই।

::: details উত্তর দেখুন
Compose, সাথে ভালো [backup](./production) ও monitoring। Kubernetes-এর সময়টুকু দোকানে দিন। চাপ বা ঝুঁকি বাড়লে image তো তৈরিই, তখন বদলানো সহজ।
:::

## সাধারণ ভুল

**১. CV-র জন্য production-এ Kubernetes।** শিখুন `kind`-এ, production-এ যা দরকার।

**২. Kubernetes Secret-কে encrypted ভাবা।** শুধু base64। etcd encryption, বা External Secrets।

**৩. `limits` ছাড়া Pod।** এক Pod পুরো node খেয়ে ফেলে, পাড়ার সবাই ভোগে।

## পাঁচ লাইনে সারাংশ

1. সাইকেল, গাড়ি, জাহাজ: দরকার বুঝে।
2. Pod, Deployment, Service: প্রথম তিন শব্দ।
3. Label মিললে তবেই জোড়া।
4. Kompose শুরু, শেষ নয়।
5. ভালো container মানেই অর্ধেক Kubernetes।

## নিজেকে যাচাই করুন

**১. Kubernetes কি Docker ব্যবহার করে?**

::: details উত্তর
সরাসরি নয়, containerd বা CRI-O। তবে Docker দিয়ে বানানো image-ই চলে ([OCI](./architecture))।
:::

**২. Swarm কি মরে গেছে?**

::: details উত্তর
না, Docker Engine-এর সাথে এখনো আসে ও হালনাগাদ হয়, তবে নতুন বড় project-এ Kubernetes-ই বেশি।
:::

## হাতে-কলমে

উপরের `shop.yaml`-এ একটি ConfigMap যোগ করুন, যা nginx-এর `index.html` বদলে দেয়।

::: details সমাধান
```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: page
data:
  index.html: "<h1>Hello from a ConfigMap</h1>"
```

Deployment-এর Pod অংশে:

```yaml
    spec:
      containers:
        - name: web
          image: nginx:1.30-alpine
          volumeMounts:
            - { name: page, mountPath: /usr/share/nginx/html }
      volumes:
        - name: page
          configMap: { name: page }
```
:::

## রিভিশন

- তিন বাহনের কোনটি কখন?
- Pod আর Deployment-এর পার্থক্য?
- Service কাউকে না পেলে আগে কী দেখবেন?
