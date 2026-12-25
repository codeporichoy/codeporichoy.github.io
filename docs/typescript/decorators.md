# ৩৮. Decorator: মাথার ওপর @

> **এই অধ্যায় শেষে পারবেন:** `@log`, `@Controller()` জাতীয় চিহ্ন পড়তে ও লিখতে, আর নতুন ও পুরোনো দুই ধরনের পার্থক্য জানতে।
>
> **আগে জানা দরকার:** [Class](./classes), [Generics](./generics)

## গল্প দিয়ে শুরু

মিষ্টির বাক্সে দোকানদার একটি ফিতা বেঁধে দিল। মিষ্টি একই, কিন্তু এখন উপহার। চাইলে একটি card-ও ঝুলিয়ে দিল। বাক্স না খুলে **বাইরে থেকে** কিছু যোগ করা: decorator।

## সহজ করে ভাবুন: মোড়ানো function

Decorator একটি সাধারণ function। Class বা method তৈরির সময় একবার ডাকা হয়, মূলটি পায়, আর বদলি ফেরত দিতে পারে।

**চালানো:** Node এখনো `@` চেনে না, তাই এই অধ্যায়ের কোড `npx tsx main.ts` দিয়ে (বা `tsc` দিয়ে JavaScript বানিয়ে) চালান।

## কোডে দেখি

### ১. প্রথম decorator

```ts
function log<This, Args extends unknown[], R>(
  method: (this: This, ...args: Args) => R,
  context: ClassMethodDecoratorContext,
) {
  const name = String(context.name);
  return function (this: This, ...args: Args): R {
    console.log(`-> ${name}(${args.join(", ")})`);
    return method.apply(this, args);
  };
}

class Shop {
  price = 15;

  @log
  bill(cups: number) {
    return cups * this.price;
  }
}
console.log(new Shop().bill(3));
```

```text [আউটপুট]
-> bill(3)
45
```

`@log` মানে `bill = log(bill)`, class তৈরির সময়ই। `This`, `Args`, `R` থাকায় মোড়ানোর পরেও `bill`-এর type হুবহু একই।

### ২. সেটিংসহ decorator

`@retry(3)` মানে `retry(3)` আগে চলে, আর **একটি decorator ফেরত দেয়**:

```ts
function retry(times: number) {
  return function <This, Args extends unknown[], R>(
    method: (this: This, ...args: Args) => Promise<R>,
    _context: ClassMethodDecoratorContext,
  ) {
    return async function (this: This, ...args: Args): Promise<R> {
      for (let left = times; ; left--) {
        try {
          return await method.apply(this, args);
        } catch (error) {
          if (left <= 1) throw error;
          console.log("failed, trying again");
        }
      }
    };
  };
}

class Bank {
  tries = 0;

  @retry(3)
  async balance() {
    if (++this.tries < 3) throw new Error("line busy");
    return 500;
  }
}
console.log(await new Bank().balance());
```

```text [আউটপুট]
failed, trying again
failed, trying again
500
```

### ৩. ভুল জায়গায় বসালে ধরা পড়ে

```ts
declare function retry(times: number): <This, Args extends unknown[], R>(
  method: (this: This, ...args: Args) => Promise<R>,
  context: ClassMethodDecoratorContext,
) => (this: This, ...args: Args) => Promise<R>;

class Shop {
  @retry(3)
  bill(cups: number) {
    return cups * 15;
  }
}
```

```text [tsc]
main.ts(7,4): error TS1241: Unable to resolve signature of method decorator when called as an expression.
  Argument of type '(cups: number) => number' is not assignable to parameter of type '(this: unknown, cups: number) => Promise<unknown>'.
    Type 'number' is not assignable to type 'Promise<unknown>'.
main.ts(7,4): error TS1270: Decorator function return type '(this: unknown, cups: number) => Promise<unknown>' is not assignable to type 'void | ((cups: number) => number)'.
  Type '(this: unknown, cups: number) => Promise<unknown>' is not assignable to type '(cups: number) => number'.
    Type 'Promise<unknown>' is not assignable to type 'number'.
```

`bill` Promise দেয় না, তাই `@retry` বসে না।

### ৪. Class-এর গায়ে: তালিকায় নাম তোলা

```ts
const handlers = new Map<string, new () => { run(): string }>();

function command(name: string) {
  return (target: new () => { run(): string }, _context: ClassDecoratorContext) => {
    handlers.set(name, target);
  };
}

@command("tea")
class MakeTea {
  run() {
    return "boiling water";
  }
}

@command("bill")
class MakeBill {
  run() {
    return "adding up";
  }
}
for (const [name, Handler] of handlers) console.log(name, "->", new Handler().run());
```

```text [আউটপুট]
tea -> boiling water
bill -> adding up
```

Framework-এর `@Controller("/tea")` ভেতরে এটিই করে: একটি তালিকায় লিখে রাখে, পরে খুঁজে নেয়।

### ৫. Field পাহারা: `accessor`

```ts
function min(low: number) {
  return <This>(target: ClassAccessorDecoratorTarget<This, number>, context: ClassAccessorDecoratorContext<This, number>) => ({
    set(this: This, value: number) {
      if (value < low) throw new RangeError(`${String(context.name)} must be >= ${low}`);
      target.set.call(this, value);
    },
  });
}
class Item {
  @min(1) accessor price = 15;
}
const tea = new Item();
tea.price = 20;
try {
  tea.price = 0;
} catch (error) {
  console.log(String(error), "| still", tea.price);
}
```

```text [আউটপুট]
RangeError: price must be >= 1 | still 20
```

`accessor` শব্দটি field-এর জন্য নিজে থেকে get আর set বানায়, যাতে decorator মোড়াতে পারে।

## দুই ধরনের decorator, গুলাবেন না

| | নতুন (standard) | পুরোনো (legacy) |
| --- | --- | --- |
| Setting | কিছু লাগে না | `"experimentalDecorators": true` |
| Function পায় | `(value, context)` | `(target, key, descriptor)` |
| Parameter-এ (`@Body() x`) | নেই | আছে |
| কোথায় | Lit, নতুন library | **NestJS, Angular, TypeORM** |

NestJS-এ কাজ করলে তাদের setting-ই রাখুন (`emitDecoratorMetadata`-সহ)। Internet-এর কোনো decorator না চললে আগে দেখুন সেটি কোন ধরনের।

## বলুন তো, কোন ক্রমে?

```ts
const tag = (name: string) => {
  console.log("make", name);
  return (_method: () => void, _context: ClassMethodDecoratorContext) => console.log("apply", name);
};
class A {
  @tag("one")
  @tag("two")
  go() {}
}
console.log("class ready");
```

::: details উত্তর দেখুন
```text [আউটপুট]
make one
make two
apply two
apply one
class ready
```

বানানো হয় ওপর থেকে নিচে, লাগানো হয় **নিচ থেকে ওপরে** (method-এর কাছেরটি আগে, যেমন ভেতরের মোড়ক আগে)। আর লক্ষ্য করুন: `go()` একবারও ডাকা হয়নি, `new A()`-ও না!
:::

## সাধারণ ভুল

**১. `node main.ts` দিয়ে চালানো।** `SyntaxError`। `tsx` দিন।

**২. ভেতরে arrow function ফেরত।** `this` হারাবে। `function (this: This, ...)`।

**৩. এক জায়গায় ব্যবহারের জন্য decorator।** সাধারণ function ডাকুন। `log("bill")` পড়তে সহজ।

## পাঁচ লাইনে সারাংশ

1. Decorator হলো মোড়ানো function।
2. Class তৈরির সময় একবার চলে।
3. সেটিং দিলে function ফেরত দেয় function।
4. নিচেরটি আগে লাগে।
5. NestJS/Angular পুরোনো ধরন।

## নিজেকে যাচাই করুন

**১. সাধারণ function-এ (class-এর বাইরে) বসে?**

::: details উত্তর
না। সেখানে শুধু মুড়িয়ে নিন: `const f = log(g)`।
:::

**২. Constructor-এর parameter-এ?**

::: details উত্তর
নতুন ধরনে নেই, পুরোনোতে আছে।
:::

**৩. Python-এর decorator-এর মতো?**

::: details উত্তর
ভাবনা এক। [Python বইয়ের](/python/) অধ্যায়টি মিলিয়ে পড়ুন।
:::

## হাতে-কলমে

`@once` লিখুন: parameter-ছাড়া method প্রথমবার চলে, পরে আগের ফলই দেয় (প্রতিটি object-এর জন্য আলাদা)।

::: details সমাধান
```ts
function once<This extends object, R>(method: (this: This) => R, _context: ClassMethodDecoratorContext) {
  const results = new WeakMap<This, { value: R }>();
  return function (this: This): R {
    let saved = results.get(this);
    if (!saved) results.set(this, (saved = { value: method.call(this) }));
    return saved.value;
  };
}
class Menu {
  @once
  load() {
    console.log("reading file...");
    return ["tea", "cake"];
  }
}
const menu = new Menu();
menu.load();
console.log(menu.load());
```

```text [আউটপুট]
reading file...
[ 'tea', 'cake' ]
```
`{ value }` দিয়ে মোড়ানো, যাতে ফল `undefined` হলেও "একবার হয়েছে" বোঝা যায়।
:::

## রিভিশন

- `@log` আসলে কী করে?
- `@retry(3)`-এ কতটি function?
- নতুন আর পুরোনো decorator চিনবেন কীভাবে?
