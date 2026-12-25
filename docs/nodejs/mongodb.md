# ৩২. MongoDB ও Mongoose: Document Database

> **এই অধ্যায় শেষে পারবেন:** Document database কখন মানায় বুঝতে, Mongoose দিয়ে model লিখতে, আর embed না reference ঠিক করতে।
>
> **আগে জানা দরকার:** [Database ও SQL](./database)

## গল্প দিয়ে শুরু

খাতায় একটি order লিখতে তিন পাতা লাগে: ক্রেতার পাতা, order-এর পাতা, item-এর পাতা। রিনার বোন মিতু অন্যভাবে রাখেন: প্রতি order-এর একটি **খাম**, ভেতরে ক্রেতার নাম, item-এর তালিকা, ঠিকানা, সব। খাম খুললেই পুরো order। কিন্তু ক্রেতা ফোন নম্বর বদলালে? সব খামে নম্বর বদলাতে হবে! দুই পদ্ধতিরই দাম আছে।

## সহজ করে ভাবুন: খাতা না খাম

| SQL | MongoDB |
| --- | --- |
| Table | Collection |
| Row | Document (JSON-এর মতো) |
| `JOIN` | একসাথে রাখা (embed), বা `$lookup` |
| আগে গঠন, পরে ডেটা | গঠন app-এ (Mongoose schema) |
| `PRIMARY KEY` | `_id` (`ObjectId`) |

## কোডে দেখি

### ১. চালু

```bash [চালাবেন না]
docker run --name shop-mongo -p 27017:27017 -d mongo:8 --replSet rs0
docker exec shop-mongo mongosh --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
```

`--replSet` না দিলেও চলে, তবে transaction আর change stream-এ লাগে।

```bash
npm install mongoose
```

### ২. Model

```js [models.js]
import mongoose from "mongoose";

const orderSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.ObjectId, ref: "Customer", required: true, index: true },
    status: { type: String, enum: ["new", "paid", "sent"], default: "new" },
    lines: {
      type: [{ _id: false, item: { type: String, required: true }, taka: { type: Number, min: 1 }, count: { type: Number, default: 1 } }],
      validate: { validator: (lines) => lines.length > 0, message: "order something" },
    },
  },
  { timestamps: true },
);

const customerSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true, match: /^01\d{9}$/ },
  name: { type: String, required: true, trim: true },
});

export const Order = mongoose.model("Order", orderSchema);
export const Customer = mongoose.model("Customer", customerSchema);
export const connect = () => mongoose.connect(process.env.MONGO_URL ?? "mongodb://localhost:27017/shop");
```

### ৩. লেখা, পড়া, বদলানো

```js [use.js]
import mongoose from "mongoose";
import { connect, Customer, Order } from "./models.js";
await connect();
await mongoose.connection.dropDatabase();
await Customer.init();

const rina = await Customer.create({ phone: "01711223344", name: "  Rina " });
await Order.create({ customer: rina._id, lines: [{ item: "tea", taka: 15, count: 2 }, { item: "cake", taka: 40 }] });
await Order.create({ customer: rina._id, status: "paid", lines: [{ item: "tea", taka: 15 }] });

const withTea = await Order.find({ "lines.item": "tea", status: "new" }).select("status lines.item -_id").lean();
console.log(JSON.stringify(withTea));

const [first] = await Order.find().populate("customer", "name").lean();
console.log(first.customer.name);

const { modifiedCount } = await Order.updateOne(
  { _id: first._id, status: "new" },
  { $set: { status: "paid" }, $push: { lines: { item: "water", taka: 10, count: 1 } } },
);
console.log("changed", modifiedCount);

await Order.create({ customer: rina._id, lines: [] }).catch((error) => console.log(error.message));
await Customer.create({ phone: "01711223344", name: "Fake" }).catch((error) => console.log(error.code, error.keyValue));
await mongoose.disconnect();
```

```text [আউটপুট]
[{"status":"new","lines":[{"item":"tea"},{"item":"cake"}]}]
Rina
changed 1
Order validation failed: lines: order something
11000 { phone: '01711223344' }
```

- `.lean()` সাধারণ object দেয়, শুধু পড়ার কাজে অনেক হালকা
- `updateOne`-এর শর্তে `status: "new"` রাখলে পড়া আর লেখার মাঝের [ফাঁক](./transactions) বন্ধ
- `unique` একটি index, validator নয়; error-এর code `11000`

### ৪. Aggregation: ধাপে ধাপে ছাঁকনি

```js [report.js]
import mongoose from "mongoose";
import { connect, Order } from "./models.js";
await connect();

const best = await Order.aggregate([
  { $match: { status: "paid" } },
  { $unwind: "$lines" },
  { $group: { _id: "$lines.item", taka: { $sum: { $multiply: ["$lines.taka", "$lines.count"] } } } },
  { $sort: { taka: -1 } },
]);
console.log(best);
await mongoose.disconnect();
```

```text [আউটপুট]
[
  { _id: 'tea', taka: 45 },
  { _id: 'cake', taka: 40 },
  { _id: 'water', taka: 10 }
]
```

`$match` সবার আগে, যাতে বাকি ধাপ কম document পায় আর index কাজে লাগে।

## Embed না reference?

| প্রশ্ন | হ্যাঁ হলে |
| --- | --- |
| সবসময় একসাথে পড়া হয়? | Embed (order-এর lines) |
| সংখ্যা ছোট ও সীমিত? | Embed (একজনের ৩টি ঠিকানা) |
| সীমাহীন বাড়ে? | আলাদা collection (post-এর comment) |
| একা একা বদলায়, অনেকে দেখায়? | Reference (ক্রেতা) |
| তখনকার মান চিরকাল লাগবে? | Copy রাখুন (order-এর **তখনকার** দাম) |

একটি document ১৬ MB-র বেশি হয় না, আর তার অনেক আগেই ধীর হয়।

**PostgreSQL না MongoDB?** ডেটার মাঝে সম্পর্ক বেশি, টাকা আছে, report চাই: PostgreSQL। এর `jsonb` column-এ খামের মতো ডেটাও রাখা যায়। একেক document-এর গঠন সত্যিই আলাদা আর সবসময় গোটা পড়া হয়: MongoDB। নিশ্চিত না হলে PostgreSQL।

## বলুন তো, Login হবে কি?

```js [login.js]
import mongoose from "mongoose";
import { connect } from "./models.js";
await connect();
const users = mongoose.connection.collection("users");
await users.insertOne({ name: "admin", pin: "9431" });

const body = JSON.parse('{"name":"admin","pin":{"$ne":null}}');
console.log("found:", (await users.findOne({ name: body.name, pin: body.pin }))?.name);

const User = mongoose.model("User", new mongoose.Schema({ name: String, pin: String }));
await User.findOne({ name: body.name, pin: body.pin }).setOptions({ sanitizeFilter: true }).catch((e) => console.log(e.name));
await mongoose.disconnect();
```

::: details উত্তর দেখুন
```text [আউটপুট]
found: admin
CastError
```

Pin না জেনেই ঢুকে গেল! `{"$ne": null}` মানে "শূন্য নয় এমন যেকোনো"। একে বলে **NoSQL injection**। সারাই: [Zod](./validation) দিয়ে `pin: z.string()` যাচাই, সাথে `mongoose.set("sanitizeFilter", true)`।
:::

## সাধারণ ভুল

**১. সব কিছু এক document-এ ঢোকানো।** Comment বাড়তে বাড়তে ১৬ MB। যা সীমাহীন, তা আলাদা।

**২. Loop-এ `findById`।** N+1 এখানেও। `find({ _id: { $in: ids } })` বা `populate`।

**৩. `MongooseError: Operation ... buffering timed out`।** `connect()` হয়নি বা ভুল ঠিকানা। চালুর সময় `await connect()`।

**৪. `findByIdAndUpdate`-এ validator চলছে না।** Update-এ নিজে থেকে চলে না: `runValidators: true`।

## পাঁচ লাইনে সারাংশ

1. Document মানে খাম, একসাথে পড়ার জিনিস একসাথে।
2. সীমিত হলে embed, সীমাহীন হলে reference।
3. শুধু পড়লে lean()।
4. শর্তসহ update দিয়ে ফাঁক বন্ধ।
5. Input যাচাই করুন, নইলে `$ne` ঢুকবে।

## নিজেকে যাচাই করুন

**১. `_id` কোথা থেকে আসে?**

::: details উত্তর
Driver বানায়: সময় + random + গুনতি। তাই মোটামুটি সময়ের ক্রমে সাজানো।
:::

**২. MongoDB-তে transaction আছে?**

::: details উত্তর
আছে, replica set-এ: `mongoose.connection.transaction(async (session) => ...)`। তবে এক document-এর update নিজেই অখণ্ড, embed করলে প্রায়ই লাগে না।
:::

**৩. Mongoose ছাড়া চলে?**

::: details উত্তর
হ্যাঁ, `mongodb` driver সোজা। Mongoose দেয় schema, validation আর `populate`।
:::

## হাতে-কলমে

প্রতি ক্রেতার মোট খরচ বের করুন, নামসহ, `$lookup` দিয়ে।

::: details সমাধান
```js [spend.js]
import mongoose from "mongoose";
import { connect, Order } from "./models.js";
await connect();
const spend = await Order.aggregate([
  { $unwind: "$lines" },
  { $group: { _id: "$customer", taka: { $sum: { $multiply: ["$lines.taka", "$lines.count"] } } } },
  { $lookup: { from: "customers", localField: "_id", foreignField: "_id", as: "who" } },
  { $project: { _id: 0, name: { $first: "$who.name" }, taka: 1 } },
]);
console.log(spend);
await mongoose.disconnect();
```

```text [আউটপুট]
[ { taka: 95, name: 'Rina' } ]
```
:::

## রিভিশন

- Embed না reference: তিনটি প্রশ্ন বলুন
- NoSQL injection-এর উদাহরণ ও সারাই?
- কখন PostgreSQL-ই নেবেন?
