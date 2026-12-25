# 🛠 Part 4: Project ও Revision

Generic মানে একবার লেখা, সবখানে নিরাপদ। এবার হাতে বানান এমন কিছু যা রোজ কাজে লাগে।

## প্রজেক্ট: Type-নিরাপদ cache

1. `Cache<K, V>`: `get`, `set`, সর্বোচ্চ সংখ্যা পেরোলে **সবচেয়ে কম ব্যবহার করাটি** বাদ (LRU)
2. `getOrLoad(key, load)`: না থাকলে `load` ডেকে জমাবে; একই সাথে দুজন চাইলেও `load` একবার
3. `for...of`-এ ঘোরা যাবে
4. `memoize(fn)`: এক parameter-এর যেকোনো async function-কে cache দিয়ে মুড়ে দেয়, type অটুট রেখে

::: details একটি সমাধান
```ts
class Cache<K, V> implements Iterable<[K, V]> {
  #data = new Map<K, V>();
  #loading = new Map<K, Promise<V>>();
  readonly #max: number;

  constructor(max = 100) {
    this.#max = max;
  }
  get(key: K): V | undefined {
    const value = this.#data.get(key);
    if (value !== undefined) this.set(key, value); // now the most recently used
    return value;
  }
  set(key: K, value: V): void {
    this.#data.delete(key);
    this.#data.set(key, value);
    if (this.#data.size > this.#max) {
      const [oldest] = this.#data.keys();
      this.#data.delete(oldest as K); // the map is not empty here
    }
  }
  async getOrLoad(key: K, load: (key: K) => Promise<V>): Promise<V> {
    const saved = this.get(key);
    if (saved !== undefined) return saved;
    const running = this.#loading.get(key) ?? load(key);
    this.#loading.set(key, running);
    try {
      const value = await running;
      this.set(key, value);
      return value;
    } finally {
      this.#loading.delete(key);
    }
  }
  [Symbol.iterator](): Iterator<[K, V]> {
    return this.#data[Symbol.iterator]();
  }
}

function memoize<K, V>(fn: (key: K) => Promise<V>, max?: number) {
  const cache = new Cache<K, V>(max);
  return (key: K): Promise<V> => cache.getOrLoad(key, fn);
}

const small = new Cache<string, number>(2);
small.set("tea", 15);
small.set("cake", 40);
small.get("tea");
small.set("bun", 10);
console.log([...small]);

const loadUser = memoize(async (id: number) => {
  console.log("loading", id);
  return { id, name: `user ${id}` };
});
const [a, b] = await Promise.all([loadUser(1), loadUser(1)]);
console.log(a === b, (await loadUser(1)).name);
```

```text [আউটপুট]
[ [ 'tea', 15 ], [ 'bun', 10 ] ]
loading 1
true user 1
```
`cake` বাদ গেল, কারণ `tea` মাঝে একবার ব্যবহার হয়েছে। আর `loading 1` ছাপল একবারই।
:::

## মিশ্র প্রশ্ন

**১. `function log<T>(x: T): void`। T-র দরকার আছে?**

::: details উত্তর
না, একবারই এসেছে। `(x: unknown)`। ([Generics](./generics))
:::

**২. `get(obj, key)`: `key`-র type কী দেবেন?**

::: details উত্তর
`K extends keyof T`, ফেরত `T[K]`। ([শর্ত](./generic-constraints))
:::

**৩. বারবার `list.find(x => x.id === id)`, তালিকা বড়। কী করবেন?**

::: details উত্তর
একবার `new Map(list.map((x) => [x.id, x]))`। ([Collection](./collections))
:::

**৪. `const p: PublicUser = user; res.json(p)`। নিরাপদ?**

::: details উত্তর
না, বাড়তি ঘরও (password) চলে যায়। হাতে বেছে নতুন object। ([Utility type](./utility-types))
:::

**৫. `JSON.stringify(new Map(...))` কী দেয়?**

::: details উত্তর
`{}`। আগে `Object.fromEntries`। ([Collection](./collections))
:::
