# ৩১. ORM: Drizzle ও Prisma

> **এই অধ্যায় শেষে পারবেন:** ORM কী দেয় আর কী নেয় বুঝতে, Drizzle ও Prisma 8 দিয়ে একই কাজ করতে, আর নিজের জন্য বাছতে।
>
> **আগে জানা দরকার:** [PostgreSQL](./postgres), [Transaction ও Migration](./transactions), TypeScript-এর [প্রথম ধারণা](../typescript/)

## গল্প দিয়ে শুরু

রিনার দোকানে বিদেশি ক্রেতা এলে একজন **দোভাষী** লাগে। দোভাষী থাকলে কথা দ্রুত হয়, ভুল শব্দ আগেই ধরা পড়ে। কিন্তু দোভাষী যা বলছেন তা না বুঝলে কখনো এক কাপ চায়ের জায়গায় একশো কাপ আসে! ORM হলো JavaScript আর SQL-এর দোভাষী। তাই SQL আগে, ORM পরে।

## সহজ করে ভাবুন: কোন দোভাষী

| | Raw SQL (`pg`) | Drizzle | Prisma |
| --- | --- | --- | --- |
| লেখেন | SQL | SQL-এর মতো TypeScript | Model-এর ভাষা |
| Table-এর বর্ণনা | Migration ফাইলে | TypeScript-এ | `contract.prisma`-তে |
| Type | নিজে | নিজে থেকে | নিজে থেকে |
| Migration | নিজে বা আলাদা tool | `drizzle-kit` | `prisma` CLI |
| SQL কতটা দেখা যায় | পুরোটা | প্রায় পুরোটা | আড়ালে, চাইলে দেখা যায় |

## কোডে দেখি

### ১. Drizzle: চেনা SQL, সাথে type

```bash
npm install drizzle-orm pg
npm install -D drizzle-kit
```

```ts [schema.ts]
import { relations } from "drizzle-orm";
import { index, integer, pgTable, text } from "drizzle-orm/pg-core";

export const customers = pgTable("customers", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  phone: text().notNull().unique(),
  name: text().notNull(),
});

export const orders = pgTable(
  "orders",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    customerId: integer("customer_id").notNull().references(() => customers.id),
    item: text().notNull(),
    taka: integer().notNull(),
  },
  (table) => [index("orders_customer").on(table.customerId)],
);

export const customerOrders = relations(customers, ({ many }) => ({ orders: many(orders) }));
export const orderCustomer = relations(orders, ({ one }) => ({
  customer: one(customers, { fields: [orders.customerId], references: [customers.id] }),
}));
```

```ts [drizzle.config.ts]
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./schema.ts",
  out: "./drizzle",
  dbCredentials: { url: "postgres://postgres:secret@localhost:5432/postgres" },
});
```

```bash
npx drizzle-kit generate --name start
npx drizzle-kit migrate
```

```bash
cat drizzle/0000_start.sql
```

```text [আউটপুট]
CREATE TABLE "customers" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "customers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"phone" text NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "customers_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "orders_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"customer_id" integer NOT NULL,
	"item" text NOT NULL,
	"taka" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_customer" ON "orders" USING btree ("customer_id");
```

Schema বদলে `generate` দিলে শুধু **তফাতটুকুর** SQL হয়। ফাইলটি পড়ুন, git-এ রাখুন, তারপর `migrate`।

```ts [drizzle.ts]
import { desc, eq, gt, sum } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema.ts";

const db = drizzle("postgres://postgres:secret@localhost:5432/postgres", { schema });
const { customers, orders } = schema;

const [rina] = await db.insert(customers).values({ phone: "01711", name: "Rina" }).returning();
await db.insert(orders).values([
  { customerId: rina.id, item: "tea", taka: 15 },
  { customerId: rina.id, item: "cake", taka: 40 },
]);

const totals = db
  .select({ name: customers.name, total: sum(orders.taka).mapWith(Number) })
  .from(customers)
  .innerJoin(orders, eq(orders.customerId, customers.id))
  .where(gt(orders.taka, 10))
  .groupBy(customers.id)
  .orderBy(desc(sum(orders.taka)));
console.log(await totals);
console.log(totals.toSQL().params);

const tree = await db.query.customers.findMany({ columns: { name: true }, with: { orders: { columns: { item: true } } } });
console.log(JSON.stringify(tree));

await db.transaction(async (tx) => {
  await tx.update(orders).set({ taka: 45 }).where(eq(orders.item, "cake"));
});
await db.$client.end();
```

```text [আউটপুট]
[ { name: 'Rina', total: 55 } ]
[ 10 ]
[{"name":"Rina","orders":[{"item":"tea"},{"item":"cake"}]}]
```

### ২. Prisma: বর্ণনা আগে

Prisma 8 (২০২৬) প্রায় নতুন করে লেখা। ইন্টারনেটের বেশির ভাগ লেখা ৭ বা তার আগের: `schema.prisma`, `prisma generate`, `new PrismaClient()`, `prisma.user.findMany()`। দুটি **মেলাবেন না**।

```bash
mkdir ../prisma-shop && cd ../prisma-shop
npm init -y >/dev/null && npm pkg set type=module
npm install -D prisma
npx prisma orm init --target postgres --authoring psl --yes
```

এতে তৈরি হয় `prisma.config.ts`, `src/prisma/db.ts` আর `src/prisma/contract.prisma`। শেষেরটিতে নিজের model:

```bash
cat > src/prisma/contract.prisma <<'END'
// use prisma-8

capabilities {
  +postgres18
  +postgresDriver
}

model Customer {
  id     Int     @id @default(autoincrement())
  phone  String  @unique
  name   String
  orders Order[]
}

model Order {
  id         Int      @id @default(autoincrement())
  item       String
  taka       Int
  customer   Customer @relation(fields: [customerId], references: [id])
  customerId Int

  @@index([customerId])
}
END
echo 'DATABASE_URL="postgres://postgres:secret@localhost:5432/shop"' > .env
```

নতুন database `shop`-এ চালাই:

```bash
node -e 'import("pg").then(async ({ default: pg }) => { const c = new pg.Client("postgres://postgres:secret@localhost:5432/postgres"); await c.connect(); await c.query("CREATE DATABASE shop"); await c.end(); })'
npx prisma contract emit
npx prisma migration plan --name start
npx prisma db migrate
```

`contract emit` type বানায়, `migration plan` তফাত থেকে migration ফাইল, `db migrate` সেটি চালায়।

```bash
cat > shop.ts <<'END'
import { db } from "./src/prisma/db.ts";
const { Customer, Order } = db.orm.public;

const rina = await Customer.create({ phone: "01711", name: "Rina" });
await Order.createAll([
  { item: "tea", taka: 15, customerId: rina.id },
  { item: "cake", taka: 40, customerId: rina.id },
]);

const list = await Customer.select("name")
  .include("orders", (order) => order.select("item", "taka").where((o) => o.taka.gt(20)))
  .all();
console.log(JSON.stringify(list));

const result = await db.transaction(async (tx) => {
  await tx.orm.public.Order.where({ item: "cake" }).updateAll({ taka: 45 });
  return tx.orm.public.Order.aggregate((a) => ({ total: a.sum("taka") }));
});
console.log(result);

await Customer.create({ phone: "01711", name: "Fake" }).catch((error) => console.log(error.sqlState, error.constraint));
await db.close();
END
```

```bash
node shop.ts
```

```text [আউটপুট]
[{"name":"Rina","orders":[{"item":"cake","taka":40}]}]
{ total: 60 }
23505 Customer_phone_key
```

`where` ছাড়া `updateAll` বা `deleteAll` লিখলে TypeScript-ই আটকায়। SQL-এর বিখ্যাত ভুলটি এখানে হয় না।

## ORM-এর তিন ফাঁদ

Prisma-র folder থেকে আগের folder-এ ফিরে আসি:

```bash
cd - >/dev/null
```

**১. N+1।** Loop-এ relation পড়া। `with` (Drizzle) বা `include` (Prisma) দিয়ে একবারে আনুন।

**২. বেশি আনা।** দরকার শুধু নাম, এল ৪০ column। `select` দিন। Password hash যেন ভুলে client-এ না যায়, সে জন্যও।

**৩. কী SQL গেল, না জানা।** Log চালু করে দেখুন:

```ts [log.ts]
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema.ts";

const db = drizzle("postgres://postgres:secret@localhost:5432/postgres", {
  schema,
  logger: { logQuery: (query) => console.log("SQL:", query) },
});
for (const { id } of await db.select({ id: schema.orders.id }).from(schema.orders)) {
  await db.query.orders.findFirst({ columns: { item: true }, where: (o, { eq }) => eq(o.id, id) });
}
await db.$client.end();
```

```text [আউটপুট]
SQL: select "id" from "orders"
SQL: select "item" from "orders" "orders" where "orders"."id" = $1 limit $2
SQL: select "item" from "orders" "orders" where "orders"."id" = $1 limit $2
```

দুটি order, তিনটি query: N+1 চোখের সামনে।

## বলুন তো, কোনটি নিরাপদ?

```ts [inject.ts]
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
const typed = "x' OR '1'='1";
const show = (query) => console.log(new PgDialect().sqlToQuery(query));
show(sql`SELECT * FROM customers WHERE phone = ${typed}`);
show(sql.raw(`SELECT * FROM customers WHERE phone = '${typed}'`));
```

::: details উত্তর দেখুন
```text [আউটপুট]
{
  sql: 'SELECT * FROM customers WHERE phone = $1',
  params: [ "x' OR '1'='1" ],
  typings: [ 'none' ]
}
{
  sql: "SELECT * FROM customers WHERE phone = 'x' OR '1'='1'",
  params: []
}
```

প্রথমটি নিরাপদ: `` sql`...` `` template string নয়, Drizzle-এর নিজের **tag**, মান `$1` হয়ে আলাদা যায়। `sql.raw`-এ মান গেছে SQL-এর ভেতরে। ORM থাকলেও raw দিয়ে injection হয়।
:::

## সাধারণ ভুল

**১. SQL না শিখেই ORM।** ধীর query-র সামনে অসহায়। [আগের তিন অধ্যায়](./database) আগে।

**২. Production-এ `drizzle-kit push` বা `prisma db update`।** এগুলো সোজা table বদলায়, ইতিহাস থাকে না। Migration ফাইল দিন।

**৩. Prisma 7-এর উত্তর Prisma 8-এ বসানো।** `package.json`-এ version দেখুন, আর সেই version-এর docs পড়ুন।

## পাঁচ লাইনে সারাংশ

1. ORM দোভাষী, SQL জানা তবু লাগে।
2. Drizzle: TypeScript-এ লেখা SQL।
3. Prisma: contract থেকে client ও migration।
4. Relation একবারে আনুন, N+1 নয়।
5. কী SQL যাচ্ছে, log-এ দেখুন।

## নিজেকে যাচাই করুন

**১. নতুন project-এ কোনটি?**

::: details উত্তর
SQL ভালো লাগলে Drizzle, model-এর ভাষা ও তৈরি tool চাইলে Prisma। দুটিই ভালো; দল যা জানে তা-ই এগিয়ে।
:::

**২. জটিল report-এর query?**

::: details উত্তর
Raw SQL, একই connection দিয়ে। ORM সবকিছুর জন্য নয়।
:::

**৩. পুরোনো Prisma project?**

::: details উত্তর
চলছে চলুক, ৭ এখনো রক্ষণাবেক্ষণে। বড় বদল পরিকল্পনা করে, test থাকা অবস্থায়।
:::

## হাতে-কলমে

Drizzle-এ `customers`-এ `email` column (খালি থাকতে পারে) যোগ করে migration বানান। কী SQL হয়?

::: details সমাধান
```bash
sed -i 's/  name: text().notNull(),/  name: text().notNull(),\n  email: text(),/' schema.ts
npx drizzle-kit generate --name email >/dev/null
cat drizzle/0001_email.sql
```

```text [আউটপুট]
ALTER TABLE "customers" ADD COLUMN "email" text;
```

`notNull()` দিলে আগের row-গুলোর জন্য migration ব্যর্থ হতো: default দিন, বা ধাপে ধাপে করুন।
:::

## রিভিশন

- ORM কী দেয়, কী লুকায়?
- N+1 কী, দুই ORM-এ সারাই কী?
- Prisma 7 আর 8 চেনার উপায়?
