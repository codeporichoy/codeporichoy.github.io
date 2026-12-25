# 🛠 Part 3: Project ও Revision

Function, class, module, অপেক্ষা আর ভুল: এবার একটি ছোট কিন্তু সত্যিকার program।

## প্রজেক্ট: কাজের লাইন (job queue)

1. `Job` interface: `name` আর `run(): Promise<string>`
2. `Queue` class: `add(job)`, আর `runAll(limit)`: একসাথে সর্বোচ্চ `limit`টি
3. প্রতিটি কাজের ফল `Result`: সফল হলে উত্তর, ব্যর্থ হলে কারণ
4. একটি কাজ ব্যর্থ হলেও বাকিরা চলবে, ফল আসবে **যোগ করার ক্রমে**

::: details একটি সমাধান
```ts [queue.ts]
export type Result = { name: string } & ({ ok: true; value: string } | { ok: false; error: string });

export interface Job {
  readonly name: string;
  run(): Promise<string>;
}

export class Queue {
  #jobs: Job[] = [];

  add(...jobs: Job[]): this {
    this.#jobs.push(...jobs);
    return this;
  }

  async runAll(limit: number): Promise<Result[]> {
    const jobs = this.#jobs.splice(0);
    const results: Result[] = [];
    let next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const index = next++;
        const job = jobs[index];
        if (job) results[index] = await Queue.#runOne(job);
      }
    };
    await Promise.all(Array.from({ length: limit }, worker));
    return results;
  }

  static async #runOne(job: Job): Promise<Result> {
    try {
      return { name: job.name, ok: true, value: await job.run() };
    } catch (error) {
      return { name: job.name, ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }
}
```

```ts
import { setTimeout as sleep } from "node:timers/promises";
import { Queue, type Job } from "./queue.ts";

let running = 0;
let most = 0;
const job = (name: string, ms: number, fail = false): Job => ({
  name,
  async run() {
    most = Math.max(most, ++running);
    await sleep(ms);
    running--;
    if (fail) throw new Error(`${name} burned`);
    return `${name} ready`;
  },
});

const results = await new Queue()
  .add(job("tea", 30), job("cake", 10, true), job("toast", 20), job("rice", 10))
  .runAll(2);

for (const r of results) console.log(r.name, r.ok ? r.value : `FAILED: ${r.error}`);
console.log("at most", most, "together");
```

```text [আউটপুট]
tea tea ready
cake FAILED: cake burned
toast toast ready
rice rice ready
at most 2 together
```
:::

## মিশ্র প্রশ্ন

**১. `private` ঘর JSON-এ যায়?**

::: details উত্তর
যায়, চলার সময় তালা নেই। `#` হলে যায় না। ([Class](./classes))
:::

**২. `names.forEach(async ...)`-এর পরের লাইন কখন চলে?**

::: details উত্তর
সাথে সাথে, কেউ অপেক্ষা করে না। `for...of` বা `Promise.all`। ([Async](./async))
:::

**৩. `import { User } from "./user.ts"`-এ লাল দাগ, `User` একটি type। কেন?**

::: details উত্তর
`type` শব্দটি নেই। `import { type User }`। ([Module](./modules-and-namespaces))
:::

**৪. ভুল password: throw না ফেরত?**

::: details উত্তর
ফেরত, এ রোজকার কথা। ([ভুল সামলানো](./error-handling))
:::

**৫. `CashPayment extends Payment extends Base extends Model`। কী বলবেন?**

::: details উত্তর
ধাপ বেশি। একটি `interface`, আর ভেতরে জিনিস জুড়ে নেওয়া। ([Class জোড়া](./oop))
:::
