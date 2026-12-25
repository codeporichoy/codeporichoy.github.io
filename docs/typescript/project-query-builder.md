# ৪৭. Project ৩: নিজের ছোট Type-নিরাপদ ORM

> **এই অধ্যায় শেষে পারবেন:** Drizzle বা Prisma ভেতরে কী ভাবে তা বুঝতে, নিজে একটি ছোট সংস্করণ বানিয়ে।
>
> **আগে জানা দরকার:** [Generics](./generics), [Mapped](./mapped-types) ও [Conditional Type](./conditional-types), [Builder](./advanced-patterns)

## গল্প দিয়ে শুরু

লাইব্রেরিতে গিয়ে বললেন, "রবীন্দ্রনাথের বই, শুধু নাম আর দাম লিখে দিন।" ভালো লাইব্রেরিয়ান চিরকুটে ঠিক দুটি ঘরই লেখেন, আর "লেখকের জুতার মাপ" চাইলে হেসে বলেন, "ওটি খাতায় নেই।" আমাদের ORM সেই লাইব্রেরিয়ান: **যা চেয়েছেন ঠিক তার type**, আর যা নেই তা চাওয়াই যাবে না।

## সহজ করে ভাবুন: Table-এর বর্ণনা থেকে সব

```mermaid
flowchart LR
  T["table বর্ণনা, একবার"] --> S["CREATE TABLE লেখা"]
  T --> R["Row type"]
  T --> I["Insert type"]
  T --> Q["নিরাপদ query"]
```

## কোডে দেখি

### ধাপ ১: Column আর table

```ts [schema.ts]
type ColumnTypes = { int: number; text: string };

export type Column = {
  readonly type: keyof ColumnTypes;
  readonly nullable?: true;
  readonly auto?: true;
};
export type Columns = Readonly<Record<string, Column>>;

export type Table<C extends Columns = Columns> = { readonly name: string; readonly columns: C };

export function table<const C extends Columns>(name: string, columns: C): Table<C> {
  return { name, columns };
}

type Value<C extends Column> = C extends { nullable: true } ? ColumnTypes[C["type"]] | null : ColumnTypes[C["type"]];

export type Row<C extends Columns> = { -readonly [K in keyof C]: Value<C[K]> };

type OptionalKeys<C extends Columns> = {
  [K in keyof C]: C[K] extends { nullable: true } | { auto: true } ? K : never;
}[keyof C];

export type Show<T> = { [K in keyof T]: T[K] } & {};
export type Insert<C extends Columns> = Show<
  Omit<Row<C>, OptionalKeys<C>> & Partial<Pick<Row<C>, OptionalKeys<C>>>
>;

export function createSql(t: Table): string {
  const lines = Object.entries(t.columns).map(([name, c]) => {
    if (c.auto) return `${name} INTEGER PRIMARY KEY`;
    return `${name} ${c.type === "int" ? "INTEGER" : "TEXT"}${c.nullable ? "" : " NOT NULL"}`;
  });
  return `CREATE TABLE ${t.name} (${lines.join(", ")})`;
}
```

ব্যবহার করে দেখি type কী দাঁড়ায়:

```ts
import { createSql, table, type Insert, type Row } from "./schema.ts";

const books = table("books", {
  id: { type: "int", auto: true },
  title: { type: "text" },
  price: { type: "int" },
  note: { type: "text", nullable: true },
});
type Book = Row<typeof books.columns>;
//   ^? { id: number; title: string; price: number; note: string | null; }
type NewBook = Insert<typeof books.columns>;
//   ^? { id?: number; title: string; price: number; note?: string | null; }
console.log(createSql(books));
```

```text [আউটপুট]
CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT NOT NULL, price INTEGER NOT NULL, note TEXT)
```

একটি বর্ণনা, তিনটি ফল। `const C` না থাকলে `"int"` হয়ে যেত ঢিলা `string`, আর সব ভেঙে পড়ত।

অংশে অংশে:
- `Value`: `"int"` → `number`, `nullable` হলে সাথে `null`
- `OptionalKeys`: প্রতিটি ঘরে হয় নিজের নাম, নয় `never`, তারপর `[keyof C]` দিয়ে নামগুলো তোলা
- `Show`: type একই রাখে, শুধু editor-এ আর error-এ সুন্দর করে খুলে দেখায় (`& {}` অংশটি সেই কৌশল)

### ধাপ ২: Query

```ts [db.ts]
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { createSql, type Columns, type Insert, type Row, type Show, type Table } from "./schema.ts";

const operators = { "=": "=", "<": "<", ">": ">", like: "LIKE" } as const;
type Operator = keyof typeof operators;

class Select<C extends Columns, Picked extends keyof C & string> {
  readonly #db: DatabaseSync;
  readonly #table: Table<C>;
  readonly #picked: readonly Picked[];
  readonly #where: readonly { sql: string; value: SQLInputValue }[];

  constructor(db: DatabaseSync, table: Table<C>, picked: readonly Picked[], where: readonly { sql: string; value: SQLInputValue }[] = []) {
    this.#db = db;
    this.#table = table;
    this.#picked = picked;
    this.#where = where;
  }

  where<K extends keyof C & string>(column: K, operator: Operator, value: NonNullable<Row<C>[K]>): Select<C, Picked> {
    const part = { sql: `${known(this.#table, column)} ${operators[operator]} ?`, value };
    return new Select(this.#db, this.#table, this.#picked, [...this.#where, part]);
  }

  toSql(): string {
    const columns = this.#picked.map((c) => known(this.#table, c)).join(", ");
    const where = this.#where.map((w) => w.sql).join(" AND ");
    return `SELECT ${columns} FROM ${this.#table.name}${where && ` WHERE ${where}`}`;
  }

  all(): Show<Pick<Row<C>, Picked>>[] {
    const rows = this.#db.prepare(this.toSql()).all(...this.#where.map((w) => w.value));
    return rows as Show<Pick<Row<C>, Picked>>[];
  }
}

function known(table: Table, column: string): string {
  if (!Object.hasOwn(table.columns, column)) throw new Error(`${table.name} has no column "${column}"`);
  return column;
}

export class Db {
  readonly #db: DatabaseSync;
  constructor(path = ":memory:") {
    this.#db = new DatabaseSync(path);
  }
  create(table: Table): void {
    this.#db.exec(createSql(table));
  }
  insert<C extends Columns>(table: Table<C>, row: Insert<C>): number {
    const entries = Object.entries(row).filter(([, value]) => value !== undefined);
    const names = entries.map(([name]) => known(table, name));
    const values = names.length ? `(${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})` : "DEFAULT VALUES";
    const sql = `INSERT INTO ${table.name} ${values}`;
    return Number(this.#db.prepare(sql).run(...entries.map(([, value]) => value as SQLInputValue)).lastInsertRowid);
  }
  select<C extends Columns, const P extends keyof C & string>(table: Table<C>, ...columns: [P, ...P[]]): Select<C, P> {
    return new Select(this.#db, table, columns);
  }
}
```

দুটি পাহারা একসাথে:
- **মান** সবসময় `?` দিয়ে, লেখার সাথে জোড়া হয় না
- **column-এর নাম** `?` দিয়ে পাঠানো যায় না, তাই `known` তালিকা মিলিয়ে নেয়। Type মুছে যাওয়ার পরেও এই পাহারা থাকে

### ধাপ ৩: ব্যবহার

```ts
import { Db } from "./db.ts";
import { table } from "./schema.ts";

const books = table("books", {
  id: { type: "int", auto: true },
  title: { type: "text" },
  price: { type: "int" },
  note: { type: "text", nullable: true },
});

const db = new Db();
db.create(books);
db.insert(books, { title: "Gitanjali", price: 200 });
db.insert(books, { title: "Golpo Guccho", price: 450, note: "gift" });
db.insert(books, { title: "x'); DROP TABLE books; --", price: 1 });

const query = db.select(books, "title", "price").where("price", ">", 100).where("title", "like", "G%");
console.log(query.toSql());
const rows = query.all();
//    ^? { title: string; price: number; }[]
for (const row of rows) console.log(row.title, row.price);
console.log(db.select(books, "id").all().length, "books still here");
```

```text [আউটপুট]
SELECT title, price FROM books WHERE price > ? AND title LIKE ?
Gitanjali 200
Golpo Guccho 450
3 books still here
```

দুষ্টু নামের বইটিও শুধু একটি বই হয়ে রইল।

### ধাপ ৪: ভুল করা অসম্ভব কি না

```ts
import { Db } from "./db.ts";
import { table } from "./schema.ts";

const books = table("books", {
  id: { type: "int", auto: true },
  title: { type: "text" },
  price: { type: "int" },
});
const db = new Db();

db.insert(books, { title: "Gitanjali" });
db.select(books, "shoeSize");
db.select(books, "title").where("price", ">", "cheap");
db.select(books, "title").all()[0]?.price;
table("bad", { id: { type: "integer" } });
```

```text [tsc]
main.ts(11,18): error TS2741: Property 'price' is missing in type '{ title: string; }' but required in type '{ id?: number; title: string; price: number; }'.
main.ts(12,18): error TS2345: Argument of type '"shoeSize"' is not assignable to parameter of type '"id" | "price" | "title"'.
main.ts(13,47): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
main.ts(14,37): error TS2339: Property 'price' does not exist on type '{ title: string; }'.
main.ts(15,22): error TS2322: Type '"integer"' is not assignable to type 'keyof ColumnTypes'.
```

পাঁচটি ভুল, পাঁচটিই চালানোর আগে ধরা। শেষের আগেরটি দেখুন: `price` table-এ আছে, কিন্তু **এই query-তে চাননি**, তাই নেই।

## আসল ORM-এর সাথে তুলনা

| আমাদের | Drizzle | Prisma |
| --- | --- | --- |
| `table(...)` | `pgTable(...)` | `schema.prisma` ফাইল |
| `Row`, `Insert` | `$inferSelect`, `$inferInsert` | তৈরি করা type |
| `.select().where()` | একই ভাবনা | `findMany({ where, select })` |
| Join, migration, transaction নেই | আছে | আছে |

আসল কাজে তৈরি একটি নিন। এখন আপনি জানেন তার ভেতরে কী হচ্ছে, আর error দেখে ভয় পাবেন না।

## বলুন তো, `as` কোথায়, কেন?

`all()`-এ `rows as Show<...>[]` আছে। এটি কি "মিথ্যা"?

::: details উত্তর দেখুন
SQLite কী দেবে তা TypeScript জানে না, আমরা জানি, কারণ SQL-টি আমরাই ওই column-গুলো দিয়ে বানিয়েছি। তবে এক জায়গায় ফাঁক: table যদি অন্য কেউ অন্য গঠনে বানিয়ে রাখে, তখন মিথ্যা। এ জন্যই **migration** আর schema এক জায়গা থেকে আসা জরুরি।
:::

## সাধারণ ভুল

**১. Column-এর নাম সরাসরি SQL-এ, "type তো আছে"।** `as any` বা JavaScript থেকে যেকোনো লেখা আসতে পারে। চলার সময়ও মেলান।

**২. একটি type-এ সব একসাথে।** `Value`, `OptionalKeys`, `Show`: ছোট নামে ভাঙলে ভুল খোঁজা যায়।

**৩. `where` নিজের object বদলায়।** একই query থেকে দুটি শাখা করলে গুলিয়ে যেত। নতুন `Select` ফেরত দিন।

## পাঁচ লাইনে সারাংশ

1. একটি বর্ণনা থেকে সব type।
2. `const` type parameter না হলে সব ঢিলা।
3. `[keyof C]` দিয়ে নাম ছাঁকা।
4. মান `?` দিয়ে, নাম তালিকা মিলিয়ে।
5. যা চেয়েছি, ঠিক তার type।

## হাতে-কলমে

`.first()` যোগ করুন: একটি row, বা `undefined`। আর তার type-এর test লিখুন।

::: details সমাধান
`Select`-এ:
```ts [চালাবেন না]
first(): Show<Pick<Row<C>, Picked>> | undefined {
  return this.all()[0];
}
```
(বড় table-এ SQL-এ `LIMIT 1` যোগ করা উচিত।) Type-এর test, একই ভাবনা `all()` দিয়ে:
```ts
import { Db } from "./db.ts";
import { table } from "./schema.ts";

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

const pens = table("pens", { id: { type: "int", auto: true }, color: { type: "text", nullable: true } });
const db = new Db();
db.create(pens);
db.insert(pens, {});
const [pen] = db.select(pens, "color").all();

const typeIsRight: Equal<NonNullable<typeof pen>, { color: string | null }> = true;
console.log(typeIsRight, pen?.color);
```

```text [আউটপুট]
true null
```
:::

## রিভিশন

- `table`-এর একটি বর্ণনা থেকে কোন তিনটি জিনিস আসে?
- `OptionalKeys` কীভাবে নাম ছাঁকে?
- Column-এর নাম চলার সময়ও মেলানো হয় কেন?
