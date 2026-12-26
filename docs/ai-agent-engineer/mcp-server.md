# ১২. MCP server, login-সহ

> **এই অধ্যায় শেষে পারবেন:** নিজের tool-গুলো MCP server হিসেবে network-এ দিতে, যেখানে প্রতিটি মানুষ শুধু **নিজের** তথ্য পান।
>
> **আগে জানা দরকার:** [Function থেকে tool](./toolkit)। MCP একদম নতুন হলে আগে [আগের বইয়ের অধ্যায়টি](/ai-engineer/mcp) দশ মিনিট পড়ুন।

## গল্প দিয়ে শুরু

করিমের `my_orders` tool-টি সবাই চায়: মিতুর editor, রিনার phone app, এক বন্ধুর agent। প্রত্যেকের জন্য আলাদা করে লেখার বদলে তিনি একটি **MCP server** চালালেন। বিকেলে মিতু দেখলেন, তিনি রিনার অর্ডারও দেখতে পাচ্ছেন। Server জানেই না কে কথা বলছে।

নিজের computer-এ চলা MCP-তে এ সমস্যা নেই, সেখানে মানুষ একজনই। Network-এ গেলেই প্রথম প্রশ্ন: **তুমি কে?**

## সহজ করে ভাবুন: হোটেলের চাবি-কার্ড

হোটেলে চাবি-কার্ড দেয় reception, দরজা নয়। দরজা শুধু কার্ড **পড়ে**: এই হোটেলের? মেয়াদ আছে? এই ঘরের?

- **Reception** = login server (Google, Keycloak, নিজের)। MCP server এটি বানায় না।
- **কার্ড** = token। লেখা থাকে কে, কোন দরজা, কতক্ষণ।
- **দরজা** = আপনার MCP server।

MCP-র নিয়মে server একটি OAuth "resource server": সে token **যাচাই** করে, বানায় না।

## কোডে দেখি

### ১. কার্ড বানানো (শুধু শেখার জন্য)

আসলে এই কাজ login server-এর। হাতে-কলমে দেখতে একটি ছোট reception:

```python
import time
import jwt          # pip install pyjwt "mcp[cli]"

SECRET, ADDRESS = "only-for-learning-" + "x" * 32, "http://127.0.0.1:8765/mcp"

def token(person, scope, seconds=600, door=ADDRESS):
    return jwt.encode({"sub": person, "client": "rina-app", "scope": scope, "aud": door, "exp": int(time.time()) + seconds}, SECRET, algorithm="HS256")

card = token("mitu", "orders:read")
print({key: value for key, value in jwt.decode(card, SECRET, algorithms=["HS256"], audience=ADDRESS).items() if key != "exp"})
```

```text [আউটপুট]
{'sub': 'mitu', 'client': 'rina-app', 'scope': 'orders:read', 'aud': 'http://127.0.0.1:8765/mcp'}
```

`aud` মানে "কোন দরজার জন্য"। এটি না মেলালে অন্য service-এর জন্য দেওয়া কার্ড দিয়েও আপনার দরজা খুলে যাবে।

### ২. Server

```python
from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.auth.provider import AccessToken
from mcp.server.auth.settings import AuthSettings
from mcp.server.mcpserver import MCPServer

class CardReader:
    async def verify_token(self, text):
        try:
            claims = jwt.decode(text, SECRET, algorithms=["HS256"], audience=ADDRESS)
        except jwt.InvalidTokenError:
            return None
        return AccessToken(token=text, client_id=claims["client"], scopes=claims["scope"].split(), expires_at=claims["exp"], subject=claims["sub"], resource=ADDRESS)

shop = MCPServer("tea-shop", instructions="Orders of Rina's tea stall.", token_verifier=CardReader(), log_level="ERROR", auth=AuthSettings(
    issuer_url="https://login.example.com", resource_server_url=ADDRESS, required_scopes=["orders:read"], validate_token_resource=True))

ORDERS = {1042: {"owner": "mitu", "item": "cake", "state": "on the way"}, 1043: {"owner": "karim", "item": "tea", "state": "delivered"},
          1044: {"owner": "mitu", "item": "bun", "state": "waiting"}}

@shop.tool()
def my_orders() -> list[dict]:
    """List the orders of the person who is signed in."""
    me = get_access_token().subject
    return [{"id": number, "item": order["item"], "state": order["state"]} for number, order in ORDERS.items() if order["owner"] == me]

@shop.tool()
def cancel_order(order_id: int) -> dict[str, str | int]:
    """Cancel one of your own waiting orders. This cannot be undone."""
    card, order = get_access_token(), ORDERS.get(order_id)
    if "orders:write" not in card.scopes:
        return {"error": "This sign-in may only read. Ask the person to allow orders:write."}
    if not order or order["owner"] != card.subject:
        return {"error": f"You have no order {order_id}."}
    if order["state"] != "waiting":
        return {"error": f"Too late, it is {order['state']}."}
    order["state"] = "cancelled"
    return {"cancelled": order_id}
```

সবচেয়ে জরুরি জিনিসটি যা **নেই**: `my_orders`-এ কোনো `customer` input নেই। কে জিজ্ঞেস করছে, তা model বলে না, কার্ড বলে।

করিমের অর্ডার বাতিল করতে চাইলে মিতু পান "You have no order 1043", "ওটি করিমের" নয়। দ্বিতীয়টি বললে অন্যের তথ্য বেরিয়ে যেত।

### ৩. চালু করে দরজায় টোকা

```python
import logging
import threading
import httpx
import uvicorn

for name in ("httpx", "httpx2", "mcp"):
    logging.getLogger(name).setLevel(logging.ERROR)

server = uvicorn.Server(uvicorn.Config(shop.streamable_http_app(), port=8765, log_level="error"))
threading.Thread(target=server.run, daemon=True).start()
while not server.started:
    time.sleep(0.05)

reply = httpx.post(ADDRESS, json={})
print(reply.status_code, reply.headers["www-authenticate"])
print(httpx.get("http://127.0.0.1:8765/.well-known/oauth-protected-resource/mcp").json()["authorization_servers"])
```

```text [আউটপুট]
401 Bearer resource_metadata="http://127.0.0.1:8765/.well-known/oauth-protected-resource/mcp"
['https://login.example.com']
```

কার্ড ছাড়া এলে server শুধু "না" বলে না, বলে দেয় **reception কোথায়**। Client সেখানে গিয়ে মানুষকে login করায়, কার্ড নিয়ে ফেরে। এভাবেই editor-এ নতুন server জুড়লে browser খুলে login চায়।

### ৪. চার রকম কার্ড

```python
import asyncio
import httpx2
from mcp.client import Client
from mcp.client.streamable_http import streamable_http_client

async def visit(card, tool, arguments):
    async with httpx2.AsyncClient(headers={"Authorization": f"Bearer {card}"}) as web:
        async with Client(streamable_http_client(ADDRESS, http_client=web)) as client:
            return (await client.call_tool(tool, arguments)).structured_content

def status(card):
    return httpx.post(ADDRESS, json={}, headers={"Authorization": f"Bearer {card}"}).status_code

print("mitu: ", asyncio.run(visit(token("mitu", "orders:read"), "my_orders", {})))
print("karim:", asyncio.run(visit(token("karim", "orders:read"), "my_orders", {})))
print("mitu, read only:", asyncio.run(visit(token("mitu", "orders:read"), "cancel_order", {"order_id": 1044})))
print("mitu, karim's:  ", asyncio.run(visit(token("mitu", "orders:read orders:write"), "cancel_order", {"order_id": 1043})))
print("mitu, own:      ", asyncio.run(visit(token("mitu", "orders:read orders:write"), "cancel_order", {"order_id": 1044})))
print("old card", status(token("mitu", "orders:read", seconds=-5)), "| other door", status(token("mitu", "orders:read", door="https://bank.example.com")),
      "| wrong scope", status(token("mitu", "menu:read")))
```

```text [আউটপুট]
mitu:  {'result': [{'id': 1042, 'item': 'cake', 'state': 'on the way'}, {'id': 1044, 'item': 'bun', 'state': 'waiting'}]}
karim: {'result': [{'id': 1043, 'item': 'tea', 'state': 'delivered'}]}
mitu, read only: {'error': 'This sign-in may only read. Ask the person to allow orders:write.'}
mitu, karim's:   {'error': 'You have no order 1043.'}
mitu, own:       {'cancelled': 1044}
old card 401 | other door 401 | wrong scope 403
```

৪০১ মানে "চিনি না, login করুন", ৪০৩ মানে "চিনি, কিন্তু এই অধিকার নেই"।

## কোন পথে দেবেন

| পথ | কখন | Login |
| --- | --- | --- |
| **stdio** | নিজের computer-এর tool, ফাইল | লাগে না, মানুষ একজন |
| **Streamable HTTP** | দলের বা সবার জন্য | লাগবেই |

## বলুন তো, কোথায় ফাঁক?

```text
@shop.tool()
def orders_of(customer: str): ...
Description: "Only use this for the signed-in customer."
```

::: details উত্তর দেখুন
নিয়মটি লেখা আছে বর্ণনায়, মানে অনুরোধ, দেয়াল নয়। Model ভুল করলে, বা কেউ prompt injection দিয়ে ভোলালে, যে কারও নাম বসবে। নামটি input থেকে সরিয়ে কার্ড থেকে নিন।
:::

## সাধারণ ভুল

**১. যে token পেলেন সেটিই অন্য service-এ পাঠানো।** কার্ডটি আপনার দরজার জন্য। Bank-এর API ডাকতে হলে server-এর নিজের আলাদা অধিকার নিন। MCP-র নিয়মেও token এভাবে পার করে দেওয়া নিষেধ।

**২. একটিই সর্বক্ষমতার চাবি সবার জন্য।** তখন log-এ সব কাজ "admin"-এর, কে করেছে জানা যায় না।

**৩. পুরো API-কে MCP বানানো।** [অধ্যায় ৯](./tool-design)-এর নিয়ম এখানেও: কাজের tool, endpoint নয়।

## পাঁচ লাইনে সারাংশ

1. Network-এ গেলে প্রথম প্রশ্ন: তুমি কে?
2. Login server কার্ড দেয়, MCP server শুধু পড়ে।
3. মেয়াদ, দরজা (`aud`), অধিকার (scope), তিনটিই মেলান।
4. "কে" কার্ড থেকে, model-এর input থেকে কখনো নয়।
5. ৪০১ চিনি না, ৪০৩ অধিকার নেই।

## নিজেকে যাচাই করুন

**১. আমাদের code-এ HS256 আর একটি গোপন শব্দ। আসল জগতে?**

::: details উত্তর
সাধারণত login server নিজের private key দিয়ে সই করে (RS256 বা ES256), আর আপনার server তার **public** key দিয়ে মেলায়। তাতে আপনার server ফাঁস হলেও কেউ নতুন কার্ড বানাতে পারে না। PyJWT-র `PyJWKClient` key-গুলো নামিয়ে দেয়।
:::

**২. `cancel_order`-এ "write" অধিকার server-জুড়ে `required_scopes`-এ দিলাম না কেন?**

::: details উত্তর
তাহলে শুধু দেখতে চাওয়া মানুষকেও লেখার অধিকার দিতে হতো। কম অধিকারে ঢুকতে দিন, বিপজ্জনক tool-এর ভেতরে আলাদা করে দেখুন।
:::

## হাতে-কলমে

প্রতিটি tool-ডাকের হিসাব রাখুন: কে, কোন tool, ফল কী। `audit` decorator লিখুন, server ছাড়াই পরীক্ষা করা যায় এমনভাবে।

::: details সমাধান
```python
import functools

LOG = []

def audit(who):
    def wrap(function):
        @functools.wraps(function)
        def call(*args, **kwargs):
            result = function(*args, **kwargs)
            LOG.append((who(), function.__name__, "refused" if isinstance(result, dict) and "error" in result else "ok"))
            return result
        return call
    return wrap

@audit(who=lambda: "mitu")
def delete_menu(item: str) -> dict:
    return {"error": "not allowed"}

delete_menu("tea")
print(LOG)
```

```text [আউটপুট]
[('mitu', 'delete_menu', 'refused')]
```

`functools.wraps` না দিলে function-এর নাম, docstring আর type হারায়, tool-এর পরিচয়পত্র ফাঁকা হয়ে যায়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- হোটেলের তিন চরিত্র, MCP-তে কারা?
- কার্ডে কী কী মেলাবেন?
- `my_orders`-এ `customer` input নেই কেন?
