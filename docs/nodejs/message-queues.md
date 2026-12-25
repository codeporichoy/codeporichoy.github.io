# ৪৭. Message Queue: RabbitMQ, Kafka ও Outbox

> **এই অধ্যায় শেষে পারবেন:** আলাদা service-এর মধ্যে message পাঠাতে, না হারিয়ে না দুবার করে, আর RabbitMQ ও Kafka-র তফাত বুঝতে।
>
> **আগে জানা দরকার:** [Background job](./jobs-queues), [Transaction](./transactions)

## গল্প দিয়ে শুরু

BullMQ ছিল এক দোকানের ভেতরের তার। এবার শহরজুড়ে দশটি দোকান। রিনার order হলে গুদাম, রান্নাঘর আর হিসাব, তিনজনকেই জানাতে হবে। রিনা প্রত্যেককে ফোন করলে গুদামের ফোন বন্ধ থাকলে আটকে যান। তার চেয়ে **ডাকঘর**: একটি চিঠি ফেলুন, ডাকঘর প্রত্যেকের বাক্সে copy দেয়, যার যখন সময় সে পড়ে।

## সহজ করে ভাবুন: দুই ধরনের ডাকঘর

| | RabbitMQ | Kafka |
| --- | --- | --- |
| ভাবুন | চিঠির বাক্স | খাতা (log) |
| পড়ার পরে | চিঠি মুছে যায় | লেখা থেকেই যায় |
| কে কী পেল | Broker মনে রাখে | পাঠক নিজের পাতার নম্বর রাখে |
| পুরোনো আবার পড়া | না | হ্যাঁ |
| ভালো | কাজ বিলানো, জটিল রাস্তা | কোটি event, ইতিহাস, analytics |
| চালানো | সহজ | ভারী |

## কোডে দেখি

### ১. RabbitMQ: এক চিঠি, দুই বাক্স

```bash [চালাবেন না]
docker run --name mq -p 5672:5672 -d rabbitmq:4-alpine
```

```bash
npm install amqplib
```

```js [mq.js]
import { connect } from "amqplib";

export const connection = await connect(process.env.AMQP_URL ?? "amqp://localhost:5672");
export const EXCHANGE = "shop";

export async function setup(channel) {
  await channel.assertExchange(EXCHANGE, "topic", { durable: true });
  await channel.assertExchange("dead", "fanout", { durable: true });
  await channel.assertQueue("dead-letters", { durable: true });
  await channel.bindQueue("dead-letters", "dead", "");
  for (const [queue, pattern] of [["stock", "order.created"], ["accounts", "order.*"]]) {
    await channel.assertQueue(queue, { durable: true, arguments: { "x-queue-type": "quorum", "x-dead-letter-exchange": "dead" } });
    await channel.bindQueue(queue, EXCHANGE, pattern);
  }
}
```

```js [send.js]
import { connection, EXCHANGE, setup } from "./mq.js";

const channel = await connection.createConfirmChannel();
await setup(channel);
const publish = (key, body) =>
  channel.publish(EXCHANGE, key, Buffer.from(JSON.stringify(body)), { persistent: true, messageId: `${key}-${body.id}`, contentType: "application/json" });

publish("order.created", { id: 1, item: "tea" });
publish("order.cancelled", { id: 1 });
publish("order.created", { id: 13, item: "poison" });
await channel.waitForConfirms();
for (const queue of ["stock", "accounts"]) console.log(queue, (await channel.checkQueue(queue)).messageCount);
await connection.close();
```

```text [আউটপুট]
stock 2
accounts 3
```

পাঠক কেউ জেগে নেই, তবু চিঠি জমা। `stock` শুধু নতুন order চায়, `accounts` চায় order-এর সব খবর। **পাঠানোর সময় রিনা জানেনই না কারা পড়ে।** `waitForConfirms()` বলে "ডাকঘর হাতে পেয়েছে"।

### ২. পড়া: ack না দেওয়া পর্যন্ত চিঠি আপনার নয়

```js [stock.js]
import { connection, setup } from "./mq.js";

const channel = await connection.createChannel();
await setup(channel);
await channel.prefetch(10);
const done = new Set();

await channel.consume("stock", async (message) => {
  if (!message) return;
  const { messageId } = message.properties;
  try {
    if (done.has(messageId)) return channel.ack(message);
    const order = JSON.parse(message.content);
    if (order.item === "poison") throw new Error("cannot understand this order");
    done.add(messageId);
    console.log("stock taken for order", order.id);
    channel.ack(message);
  } catch (error) {
    console.log(messageId, "->", error.message);
    const tryAgain = !message.fields.redelivered;
    channel.nack(message, false, tryAgain);
  }
});

setTimeout(async () => {
  console.log("dead letters:", (await channel.checkQueue("dead-letters")).messageCount);
  await connection.close();
}, 1500);
```

```text [আউটপুট]
stock taken for order 1
order.created-13 -> cannot understand this order
order.created-13 -> cannot understand this order
dead letters: 1
```

- **`ack`**: কাজ শেষ, মুছে ফেলো। কাজের **পরে** দিন, আগে নয়
- **`nack(..., true)`**: পারিনি, আবার দাও। সবসময় `true` দিলে "বিষ" চিঠিটি সেকেন্ডে হাজারবার ঘুরত! RabbitMQ 4-এ `x-delivery-limit` থাকলেও নিজে `nack` করা চিঠি তাতে গোনা হয় না
- **`nack(..., false)`**: দ্বিতীয়বারও পারিনি, **dead letter queue**-তে যাক, বাকিদের না আটকে। সেখানে কেউ যেন চোখ রাখে
- **`prefetch(10)`**: একবারে দশটির বেশি হাতে নয়
- **`done`**: একই চিঠি দুবার এলেও কাজ একবার (আসলে database-এ `UNIQUE`)

### ৩. Outbox: order আছে, চিঠি নেই?

```js [চালাবেন না]
await saveOrder(order);      // হলো
await publish(order);        // ঠিক এখানে বিদ্যুৎ গেল
```

Order আছে, গুদাম জানে না। উল্টো করলে গুদাম জানে, order নেই। Database আর broker-এর এক transaction হয় না। তাই চিঠিটিও আগে **database-এ**:

```js [outbox.js]
import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(":memory:");
db.exec(`
  CREATE TABLE orders (id INTEGER PRIMARY KEY, item TEXT);
  CREATE TABLE outbox (id INTEGER PRIMARY KEY, topic TEXT, body TEXT, sent INTEGER DEFAULT 0);
`);

function placeOrder(item) {
  db.exec("BEGIN");
  try {
    const order = db.prepare("INSERT INTO orders (item) VALUES (?) RETURNING *").get(item);
    db.prepare("INSERT INTO outbox (topic, body) VALUES (?, ?)").run("order.created", JSON.stringify(order));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

async function relay(publish) {
  for (const row of db.prepare("SELECT * FROM outbox WHERE sent = 0 ORDER BY id").all()) {
    await publish(row.topic, row.body);
    db.prepare("UPDATE outbox SET sent = 1 WHERE id = ?").run(row.id);
  }
}

placeOrder("tea");
await relay(async () => { throw new Error("broker is down"); }).catch((error) => console.log(error.message));
await relay(async (topic, body) => console.log("sent", topic, body));
await relay(async () => console.log("never"));
```

```text [আউটপুট]
broker is down
sent order.created {"id":1,"item":"tea"}
```

Relay প্রতি সেকেন্ডে চলে। Publish-এর পরে, `sent = 1`-এর আগে মরলে চিঠি **দুবার** যাবে, কিন্তু কখনো হারাবে না। তাই পাঠককে দুবারের জন্য তৈরি থাকতেই হয়।

## Kafka: খাতার পাতা

```js [চালাবেন না]
import { Kafka } from "kafkajs";
const kafka = new Kafka({ clientId: "shop", brokers: ["localhost:9092"] });

const producer = kafka.producer({ idempotent: true });
await producer.connect();
await producer.send({ topic: "orders", messages: [{ key: "customer-7", value: JSON.stringify(order) }] });

const consumer = kafka.consumer({ groupId: "stock" });
await consumer.connect();
await consumer.subscribe({ topic: "orders", fromBeginning: true });
await consumer.run({ eachMessage: async ({ message, partition }) => handle(JSON.parse(message.value)) });
```

- Topic ভাগ থাকে **partition**-এ; ক্রম ঠিক থাকে শুধু **এক partition-এর ভেতরে**। একই `key` সবসময় একই partition-এ যায়, তাই এক ক্রেতার event ক্রমে থাকে
- এক **group**-এর ভেতরে প্রতি partition পড়ে একজনই। তাই partition ৬টি হলে ৭ম worker বসে থাকে
- প্রতি group নিজের পাতার নম্বর (offset) রাখে। নতুন service এসে প্রথম পাতা থেকে পড়তে পারে

`kafkajs` বহুদিন নতুন version পায়নি; নতুন project-এ Confluent-এর `@confluentinc/kafka-javascript`-ও দেখুন, লেখার ধরন প্রায় একই।

## বলুন তো, ack কখন?

```js [চালাবেন না]
channel.consume("stock", async (message) => {
  channel.ack(message);
  await takeStock(JSON.parse(message.content));
});
```

::: details উত্তর দেখুন
`takeStock` চলার সময় process মরলে চিঠি **হারিয়ে গেছে**: broker আগেই মুছে ফেলেছে। একে "সর্বোচ্চ একবার" বলে। কাজের পরে ack দিলে "অন্তত একবার"। সাধারণত দ্বিতীয়টি চাই, সাথে idempotent কাজ।
:::

## সাধারণ ভুল

**১. দুটি service, একটি দল, তবু Kafka।** HTTP বা BullMQ-ই যথেষ্ট। Broker চালানোও একটি কাজ।

**২. Message-এ পুরো user।** বড়, আর পুরোনো হয়ে যায়। id আর যা **ঘটেছে** তার দরকারি অংশ।

**৩. Event-এর গঠন হঠাৎ বদল।** পুরোনো পাঠক ভাঙে। ঘর যোগ করুন, সরাবেন না; বড় বদলে `order.created.v2`।

## পাঁচ লাইনে সারাংশ

1. পাঠায় যে, সে পাঠক চেনে না।
2. কাজ শেষে ack।
3. বারবার ব্যর্থ হলে dead letter।
4. Outbox: চিঠিও একই transaction-এ।
5. অন্তত একবার, তাই idempotent।

## নিজেকে যাচাই করুন

**১. Exchange আর queue?**

::: details উত্তর
Exchange ঠিক করে কোন বাক্সে যাবে, queue-তে জমা থাকে।
:::

**২. "ঠিক একবার" হয়?**

::: details উত্তর
Broker একা পারে না। অন্তত-একবার + idempotent পাঠক = ফলে একবার।
:::

**৩. Redis Streams, NATS, SQS?**

::: details উত্তর
একই ধারণা। AWS-এ থাকলে SQS সবচেয়ে কম ঝামেলা।
:::

## হাতে-কলমে

`accounts` queue-র পাঠক লিখুন, যে `order.created`-এ `+1`, `order.cancelled`-এ `-1` করে শেষে মোট ছাপে।

::: details সমাধান
```js [accounts.js]
import { connection, setup } from "./mq.js";
const channel = await connection.createChannel();
await setup(channel);

let open = 0;
await channel.consume("accounts", (message) => {
  open += message.fields.routingKey === "order.created" ? 1 : -1;
  channel.ack(message);
});
setTimeout(async () => {
  console.log("open orders:", open);
  await connection.close();
}, 500);
```

```text [আউটপুট]
open orders: 1
```

`accounts`-এর নিজের বাক্স, তাই `stock` আগে পড়ে ফেললেও তার copy আছে।
:::

## রিভিশন

- RabbitMQ আর Kafka: চিঠি না খাতা?
- Outbox ছাড়া কোন ফাঁক থাকে?
- Dead letter queue কেন?
