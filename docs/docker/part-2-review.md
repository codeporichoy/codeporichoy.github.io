# 🛠 Part 2: Project ও Revision

এখন যেকোনো app-কে নিজের image বানাতে পারেন: ছোট, দ্রুত, নিরাপদ।

## প্রজেক্ট: একটি image-এর ওজন কমানো

নিচের ইচ্ছা করে খারাপ Dockerfile-টি নিয়ে কাজ করুন:

1. আকার মেপে রাখুন
2. একটি একটি করে ঠিক করুন: base, `.dockerignore`, ক্রম, multi-stage, user
3. শেষে আবার মাপুন, আর দেখান যে `.env` ভেতরে নেই ও app root নয়

::: details একটি সমাধান
```bash
mkdir weigh && cd weigh
cat > server.go <<'END'
package main

import ("fmt"; "net/http"; "os")

func main() {
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) { fmt.Fprintf(w, "user %d says hi\n", os.Getuid()) })
	http.ListenAndServe(":8080", nil)
}
END
echo "SECRET=demo" > .env
printf 'FROM golang:1.27-alpine\nCOPY . .\nRUN go build -o server server.go\nCMD ./server\n' > Dockerfile
docker build -q -t weigh:before . > /dev/null

printf '.env\n.git\nDockerfile\n' > .dockerignore
cat > Dockerfile <<'END'
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY server.go .
RUN CGO_ENABLED=0 go build -ldflags="-s -w" -o /server server.go

FROM gcr.io/distroless/static-debian13:nonroot
COPY --from=build /server /server
EXPOSE 8080
CMD ["/server"]
END
docker build -q -t weigh:after . > /dev/null 2>&1

mb() { echo "$1: $(( $(docker image inspect -f '{{.Size}}' $1) / 1000000 )) MB on disk"; }
mb weigh:before; mb weigh:after
docker run -d --name server -p 8080:8080 weigh:after > /dev/null && sleep 1 && curl -s localhost:8080
docker cp server:/.env . 2>&1 | grep -o "Could not find.*"
```

```text [আউটপুট]
weigh:before: 509 MB on disk
weigh:after: 15 MB on disk
user 65532 says hi
Could not find the file /.env in container server
```
:::

## মিশ্র প্রশ্ন

**১. কোড বদলাই, প্রতিবার `npm ci` চলে।**

::: details উত্তর
`COPY . .` আগে আছে। আগে শুধু `package*.json`, তারপর `npm ci`, শেষে কোড। ([Cache](./cache-optimization))
:::

**২. `RUN rm -rf /big` দিলাম, image ছোট হলো না।**

::: details উত্তর
নিচের layer-এ রয়ে গেছে। একই `RUN`-এ, বা multi-stage। ([Image](./images))
:::

**৩. `docker run image --help` আমার app-এর help দেখাক।**

::: details উত্তর
`ENTRYPOINT` দিন। ([নির্দেশ](./dockerfile-instructions))
:::

**৪. Private npm token build-এ দেব কীভাবে?**

::: details উত্তর
`RUN --mount=type=secret`, `ARG` নয়। ([Cache ও BuildKit](./cache-optimization))
:::

**৫. Alpine-এ বানানো binary Debian-এ "not found"।**

::: details উত্তর
musl বনাম glibc। একই পরিবারের base নিন, বা `CGO_ENABLED=0`। ([ছোট Image](./image-optimization))
:::
