# ৪৫. Project ১: Terminal-এ কাজের তালিকা

> **এই অধ্যায় শেষে পারবেন:** শূন্য থেকে একটি পূর্ণ ছোট app বানাতে, যেখানে ভুল command দিলে TypeScript আর app দুটিই সামলায়।
>
> **আগে জানা দরকার:** Part 1 থেকে 3, আর [Runtime Validation](./runtime-validation)

## গল্প দিয়ে শুরু

ফ্রিজের গায়ে কাগজ: "দুধ আনা, বিল দেওয়া"। কাজ শেষে কাটাকাটি, কদিন পর কিছুই পড়া যায় না। আজ সেই কাগজটি terminal-এ আনব। ছোট, কিন্তু এতে বইয়ের প্রথম অর্ধেকের প্রায় সবকিছু লাগে।

## সহজ করে ভাবুন: আগে type, পরে কোড

যা বানাব:

```text
node todo.ts add "buy milk" --by 2026-12-30
node todo.ts done 1
node todo.ts list
```

তিন ভাগে:

```mermaid
flowchart LR
  A["লেখা: add 'buy milk'"] --> P["parse: Command"] --> R["run: নতুন তালিকা + message"] --> S[("todos.json")]
```

`parse` আর `run` কোনো ফাইল ছোঁয় না, তাই পরীক্ষা সহজ। ফাইল ছোঁয় শুধু শেষ ধাপ।

## কোডে দেখি

### ধাপ ১: জগৎটা type-এ

```ts [types.ts]
import { z } from "zod";

export const Todo = z.object({
  id: z.number().int(),
  text: z.string(),
  by: z.iso.date().optional(),
  doneAt: z.iso.datetime().optional(),
});
export type Todo = z.infer<typeof Todo>;

export type Command =
  | { type: "add"; text: string; by?: string }
  | { type: "done"; id: number }
  | { type: "remove"; id: number }
  | { type: "list"; all: boolean };
```

`done: boolean` নয়, `doneAt`: কখন শেষ হলো তাও জানা যায়। দুটি রাখলে একদিন অমিল হতো।

### ধাপ ২: লেখা থেকে `Command`

Node-এর নিজের `parseArgs` আছে, library লাগবে না:

```ts [parse.ts]
import { parseArgs } from "node:util";
import { z } from "zod";
import type { Command } from "./types.ts";

export class UsageError extends Error {}

function readId(text: string | undefined): number {
  const id = Number(text);
  if (!text || !Number.isInteger(id)) throw new UsageError(`need a task number, got "${text ?? ""}"`);
  return id;
}

export function parse(args: string[]): Command {
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: { by: { type: "string" }, all: { type: "boolean", default: false } },
  });
  const [name = "list", ...rest] = positionals;

  switch (name) {
    case "add": {
      const text = rest.join(" ").trim();
      if (!text) throw new UsageError("what should be added?");
      if (values.by === undefined) return { type: "add", text };
      if (!z.iso.date().safeParse(values.by).success) throw new UsageError(`"${values.by}" is not a date like 2026-12-30`);
      return { type: "add", text, by: values.by };
    }
    case "done":
    case "remove":
      return { type: name, id: readId(rest[0]) };
    case "list":
      return { type: "list", all: values.all };
    default:
      throw new UsageError(`unknown command "${name}"`);
  }
}
```

লক্ষ্য করুন: `parseArgs`-এর `values.by`-এর type `string | undefined`, আর `values.all`-এর `boolean`, কারণ default আছে। Options object থেকে type বের করা ([Part 5](./keyof-typeof))।

```ts
import { parse } from "./parse.ts";

console.log(parse(["add", "buy", "milk", "--by", "2026-12-30"]));
console.log(parse(["done", "1"]), parse([]));
for (const bad of [["done", "one"], ["add"], ["fly"], ["add", "x", "--by", "tomorrow"]]) {
  try {
    parse(bad);
  } catch (error) {
    console.log(String(error));
  }
}
```

```text [আউটপুট]
{ type: 'add', text: 'buy milk', by: '2026-12-30' }
{ type: 'done', id: 1 } { type: 'list', all: false }
Error: need a task number, got "one"
Error: what should be added?
Error: unknown command "fly"
Error: "tomorrow" is not a date like 2026-12-30
```

### ধাপ ৩: নিয়ম

```ts [run.ts]
import type { Command, Todo } from "./types.ts";

export type Result = { todos: readonly Todo[]; message: string };

export function run(todos: readonly Todo[], command: Command, now: Date): Result {
  switch (command.type) {
    case "add": {
      const id = Math.max(0, ...todos.map((t) => t.id)) + 1;
      const { type: _, ...rest } = command;
      return { todos: [...todos, { id, ...rest }], message: `added ${id}` };
    }
    case "done": {
      if (!todos.some((t) => t.id === command.id)) return { todos, message: `no task ${command.id}` };
      const doneAt = now.toISOString();
      return { todos: todos.map((t) => (t.id === command.id ? { ...t, doneAt } : t)), message: `done ${command.id}` };
    }
    case "remove":
      return { todos: todos.filter((t) => t.id !== command.id), message: `removed ${command.id}` };
    case "list": {
      const today = now.toISOString().slice(0, 10);
      const shown = todos
        .filter((t) => command.all || !t.doneAt)
        .toSorted((a, b) => (a.by ?? "9999").localeCompare(b.by ?? "9999"));
      const line = (t: Todo) =>
        `${t.doneAt ? "✓" : "·"} ${t.id} ${t.text}${t.by ? ` (${t.by < today && !t.doneAt ? "LATE " : ""}${t.by})` : ""}`;
      return { todos, message: shown.map(line).join("\n") || "nothing to do" };
    }
    default:
      return command satisfies never;
  }
}
```

- `now` বাইরে থেকে আসে, তাই test-এ যেকোনো দিন বসানো যায়
- পুরোনো তালিকা বদলায় না, নতুনটি ফেরত
- `Command`-এ নতুন ধরন যোগ করলে শেষের `satisfies never` লাল হবে

```ts
import { parse } from "./parse.ts";
import { run } from "./run.ts";
import type { Todo } from "./types.ts";

const now = new Date("2026-12-25T10:00:00Z");
let todos: readonly Todo[] = [];
for (const line of ["add pay bill --by 2026-12-20", "add buy milk", "add call mum --by 2026-12-30", "done 2", "done 7", "list", "list --all"]) {
  const result = run(todos, parse(line.split(" ")), now);
  todos = result.todos;
  console.log(`$ ${line}\n${result.message}`);
}
```

```text [আউটপুট]
$ add pay bill --by 2026-12-20
added 1
$ add buy milk
added 2
$ add call mum --by 2026-12-30
added 3
$ done 2
done 2
$ done 7
no task 7
$ list
· 1 pay bill (LATE 2026-12-20)
· 3 call mum (2026-12-30)
$ list --all
· 1 pay bill (LATE 2026-12-20)
· 3 call mum (2026-12-30)
✓ 2 buy milk
```

### ধাপ ৪: ফাইল আর শুরুর জায়গা

```ts [store.ts]
import { readFile, rename, writeFile } from "node:fs/promises";
import { z } from "zod";
import { Todo } from "./types.ts";

export async function load(path: string): Promise<Todo[]> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
    throw error;
  }
  return z.array(Todo).parse(JSON.parse(text)) as Todo[];
}

export async function save(path: string, todos: readonly Todo[]): Promise<void> {
  await writeFile(`${path}.new`, JSON.stringify(todos, null, 2));
  await rename(`${path}.new`, path);
}
```

- ফাইল **নেই** মানে খালি তালিকা। কিন্তু ফাইল **নষ্ট** হলে চুপ করে খালি ধরা যাবে না, নইলে পরের `save` সব মুছে দেবে!
- আগে নতুন নামে লিখে তারপর নাম বদল: মাঝপথে বিদ্যুৎ গেলেও পুরোনোটি অক্ষত

```ts [todo.ts]
import { parse, UsageError } from "./parse.ts";
import { run } from "./run.ts";
import { load, save } from "./store.ts";

const FILE = process.env.TODO_FILE ?? "todos.json";

try {
  const command = parse(process.argv.slice(2));
  const todos = await load(FILE);
  const result = run(todos, command, new Date());
  if (result.todos !== todos) await save(FILE, result.todos);
  console.log(result.message);
} catch (error) {
  if (!(error instanceof UsageError)) throw error;
  console.error(`${error.message}\nuse: add <text> [--by date] | done <n> | remove <n> | list [--all]`);
  process.exitCode = 1;
}
```

`result.todos !== todos`: `list`-এ তালিকা হুবহু একই object, তাই ফাইলে অকারণে লেখা হয় না।

### ধাপ ৫: Test

```ts
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const folder = mkdtempSync(join(tmpdir(), "todo-"));
const todo = (...args: string[]) =>
  execFileSync("node", ["todo.ts", ...args], {
    encoding: "utf8",
    env: { ...process.env, TODO_FILE: join(folder, "t.json") },
  }).trim();

try {
  assert.equal(todo("list"), "nothing to do");
  assert.equal(todo("add", "buy milk"), "added 1");
  assert.equal(todo("list"), "· 1 buy milk");
  assert.equal(todo("done", "1"), "done 1");
  assert.equal(todo("list"), "nothing to do");
  console.log("whole app works");
} finally {
  rmSync(folder, { recursive: true });
}
```

```text [আউটপুট]
whole app works
```

আসল program, আসল ফাইল, আলাদা একটি অস্থায়ী folder-এ।

## বলুন তো, কেন আলাদা?

`run` নিজে `new Date()` ডাকলে আর নিজে ফাইলে লিখলে কী সমস্যা হতো?

::: details উত্তর দেখুন
`LATE` পরীক্ষা করতে ঘড়ি বদলাতে হতো, আর প্রতিটি test ফাইলে লিখত, একটি আরেকটির ডেটা নষ্ট করত। **ভেতরে নিয়ম, কিনারায় জগৎ।**
:::

## সাধারণ ভুল

**১. সব এক ফাইলে `if (args[0] === "add")`।** পঞ্চম command-এ জট। আগে `Command` বানান, পরে চালান।

**২. `JSON.parse(...) as Todo[]`।** হাতে ফাইল বদলালে অদ্ভুত জায়গায় ভাঙবে।

**৩. `catch {}` দিয়ে "ফাইল নেই" ধরা।** অনুমতি নেই, নষ্ট JSON, সবই "খালি" হয়ে যায়, আর ডেটা হারায়।

## পাঁচ লাইনে সারাংশ

1. আগে type, তারপর কোড।
2. লেখা → `Command` → ফল।
3. সময় আর ফাইল কিনারায়।
4. নতুন ধরন যোগে `never` মনে করায়।
5. নতুন নামে লিখে তারপর নাম বদল।

## হাতে-কলমে

`edit <n> <new text>` যোগ করুন। `Command` থেকে শুরু করুন, তারপর লাল দাগ অনুসরণ করুন।

::: details সমাধান
১. `Command`-এ `| { type: "edit"; id: number; text: string }`। সাথে সাথে `run.ts`-এর `satisfies never` লাল।

২. `run`-এ:
```ts [চালাবেন না]
case "edit":
  return {
    todos: todos.map((t) => (t.id === command.id ? { ...t, text: command.text } : t)),
    message: `changed ${command.id}`,
  };
```
৩. `parse`-এ:
```ts [চালাবেন না]
case "edit": {
  const text = rest.slice(1).join(" ").trim();
  if (!text) throw new UsageError("what is the new text?");
  return { type: "edit", id: readId(rest[0]), text };
}
```
তৃতীয় ধাপটি TypeScript মনে করায়নি (`default` আছে), সেটি test-এর কাজ।
:::

## রিভিশন

- কোন দুটি অংশ ফাইল ছোঁয় না?
- `doneAt` কেন `done`-এর চেয়ে ভালো?
- নষ্ট ফাইলকে খালি ধরলে কী ক্ষতি?
