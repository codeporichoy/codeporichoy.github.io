# ৪২. Socket: নেটওয়ার্কের ভেতরে

> **এই অধ্যায় শেষে পারবেন:** দুটি প্রোগ্রামকে সরাসরি কথা বলাতে, আর `requests`-এর নিচে আসলে কী ঘটে তা বুঝতে।
>
> **আগে জানা দরকার:** [API ও requests](./apis), [Context Manager](./context-managers)। নেটওয়ার্কের মূল ধারণা: [Networking](/networking/)

## গল্প দিয়ে শুরু

ব্রাউজার, WhatsApp, গেম, ডেটাবেস: সবার নিচে একই জিনিস, **socket**। রোজকার কাজে হয়তো সরাসরি লিখবেন না। কিন্তু "Connection refused" বা "Address already in use" দেখলে, যে socket চেনে সে ৫ মিনিটে সমাধান করে।

## সহজ করে ভাবুন: ফোনকল

| ফোন | Socket |
| --- | --- |
| বাড়ির ঠিকানা | IP address |
| ঘরের এক্সটেনশন নম্বর | port |
| ফোন সেট নিয়ে বসা | `bind`, `listen` |
| রিসিভার তোলা | `accept` |
| ডায়াল করা | `connect` |
| কথা বলা | `send`, `recv` |

- **TCP** হলো ফোনকল: সংযোগ আছে, সব কথা ক্রমে পৌঁছায়।
- **UDP** হলো মাইকে ঘোষণা: দ্রুত, কিন্তু কেউ শুনল কি না জানা নেই। ভিডিও কল, গেম।

## কোডে দেখি

### ১. সার্ভার ও ক্লায়েন্ট

একই ফাইলে দেখাতে সার্ভারকে আলাদা thread-এ রেখেছি ([৪৪ নম্বর অধ্যায়](./concurrency))।

```python
import socket
import threading

def serve_once(server):
    connection, address = server.accept()
    with connection:
        text = connection.recv(1024).decode()
        connection.sendall(f"পেলাম: {text}".encode())

server = socket.create_server(("127.0.0.1", 0))
port = server.getsockname()[1]
threading.Thread(target=serve_once, args=(server,)).start()

with socket.create_connection(("127.0.0.1", port), timeout=5) as client:
    client.sendall("হ্যালো".encode())
    print(client.recv(1024).decode())
server.close()
```

```text [আউটপুট]
পেলাম: হ্যালো
```

- `127.0.0.1` মানে এই কম্পিউটার নিজে। Port `0` মানে "খালি একটি বেছে দাও"।
- নেটওয়ার্কে যায় শুধু **bytes**, তাই `encode()` ও `decode()`।

### ২. TCP একটি নদী, চিঠি নয়

সবচেয়ে বড় ভুল ধারণা: "একবার `send` = একবার `recv`"। আসলে bytes নদীর মতো বয়ে আসে; টুকরো হতে পারে, জোড়াও লাগতে পারে। তাই বার্তার সীমানা নিজেকে ঠিক করতে হয়। সহজ নিয়ম: এক লাইনে এক বার্তা।

```python
def handle(server):
    connection, _ = server.accept()
    with connection, connection.makefile("rw", encoding="utf-8", newline="\n") as stream:
        for line in stream:
            stream.write(line.strip().upper() + "\n")
            stream.flush()

server = socket.create_server(("127.0.0.1", 0))
threading.Thread(target=handle, args=(server,)).start()

with socket.create_connection(server.getsockname(), timeout=5) as client:
    with client.makefile("rw", encoding="utf-8", newline="\n") as stream:
        stream.write("one\ntwo\n")
        stream.flush()
        print(stream.readline().strip(), stream.readline().strip())
server.close()
```

```text [আউটপুট]
ONE TWO
```

`makefile` socket-কে ফাইলের মতো করে দেয়, তখন লাইন ধরে পড়া যায়।

### ৩. HTTP-ও শুধু লেখা

`requests.get("http://example.com")` ভেতরে socket দিয়ে এই লেখাটিই পাঠায়:

```python [চালাবেন না]
import socket

with socket.create_connection(("example.com", 80), timeout=10) as sock:
    sock.sendall(b"GET / HTTP/1.1\r\nHost: example.com\r\nConnection: close\r\n\r\n")
    print(sock.recv(200).decode())
```

```text
HTTP/1.1 200 OK
Content-Type: text/html
...
```

`https` হলে মাঝখানে `ssl` স্তর বসে, লেখাটি তালাবদ্ধ হয়ে যায়।

### ৪. এক লাইনে ফাইল শেয়ার

```bash
python -m http.server 8000
```

এই ফোল্ডার এখন `http://localhost:8000`-এ। একই Wi-Fi-র সবাই দেখতে পাবে, তাই গোপন ফাইলের ফোল্ডারে চালাবেন না। শুধু নিজের জন্য: `--bind 127.0.0.1`।

## বলুন তো, কোন error কী বলছে?

১. `ConnectionRefusedError`
২. `TimeoutError`
৩. `OSError: Address already in use`
৪. `socket.gaierror`

::: details উত্তর দেখুন
১. কম্পিউটার আছে, কিন্তু ওই port-এ কেউ শুনছে না। সার্ভার চালু তো?
২. কোনো সাড়াই নেই। Firewall, ভুল IP, বা নেট নেই।
৩. ওই port-এ আরেকটি প্রোগ্রাম (প্রায়ই আপনার আগেরবারেরটি) চলছে।
৪. নামটি থেকে IP পাওয়া গেল না। বানান বা DNS।
:::

## সাধারণ ভুল

**১. একবার `recv` করেই পুরো বার্তা পেয়েছি ভাবা।** নিজের কম্পিউটারে চলে, আসল নেটওয়ার্কে মাঝেমধ্যে ভাঙে।

**২. `send`-এর বদলে `sendall` না নেওয়া।** `send` আংশিক পাঠিয়েও ফিরতে পারে।

**৩. `0.0.0.0`-তে শোনা।** মানে সব দিক থেকে ঢোকা যাবে। পরীক্ষার সময় `127.0.0.1`।

**৪. সব নিজে বানানো।** বার্তার সীমানা, নিরাপত্তা, আবার সংযোগ: HTTP, WebSocket এগুলো আগেই সমাধান করেছে।

## পাঁচ লাইনে সারাংশ

1. IP হলো ঠিকানা, port হলো ঘর।
2. সার্ভার: `create_server`, `accept`। ক্লায়েন্ট: `create_connection`।
3. TCP ক্রমে ও নিশ্চিত, UDP দ্রুত কিন্তু অনিশ্চিত।
4. TCP-তে বার্তার সীমানা নেই, নিজে ঠিক করুন।
5. কাজে সাধারণত HTTP; socket জানা লাগে বোঝার জন্য।

## নিজেকে যাচাই করুন

**১. `recv` খালি `b""` দিলে মানে কী?**

::: details উত্তর
অপর পক্ষ সংযোগ বন্ধ করেছে। লুপ থামান। Error নয়।
:::

**২. ভিডিও কলে হারানো অংশ আবার পাঠানো হয় না কেন?**

::: details উত্তর
আধা সেকেন্ড আগের ছবি এখন এসে লাভ নেই। দেরির চেয়ে একটু ঝাপসা ভালো।
:::

## হাতে-কলমে

"সময় সার্ভার" বানান: ক্লায়েন্ট `time` পাঠালে এখনকার সময়, `quit` পাঠালে বিদায় জানিয়ে বন্ধ, অন্য কিছু হলে "বুঝিনি"। দ্বিতীয় terminal থেকে পরীক্ষা করুন: `nc 127.0.0.1 9000` (Linux/macOS)।

## রিভিশন

- ফোনকলের তুলনায় `bind`, `accept`, `connect`?
- "TCP নদী, চিঠি নয়" মানে কী?
- `ConnectionRefused` আর `Timeout` এর পার্থক্য?
