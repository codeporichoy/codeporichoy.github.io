# Part 2 রিভিশন

> Agent-এর হাত তৈরি: নিজের tool, বাইরের server, code-এর বাক্স, browser, আর অন্য agent।

## এক পাতায় Part 2

| অধ্যায় | এক লাইনে |
| --- | --- |
| [৯. ভালো tool](./tool-design) | রাঁধুনির জন্য বানান, endpoint ধরে নয় |
| [১০. ছোট ফল](./tool-results) | কত আছে, সেরা কয়েকটি, বাকিটা কীভাবে |
| [১১. অনেক tool](./many-tools) | আগে কমান, তারপর খোঁজা |
| [১২. MCP server](./mcp-server) | "কে" আসে কার্ড থেকে |
| [১৩. MCP client](./mcp-client) | বাছাই, নাম, আঙুলের ছাপ |
| [১৪. Sandbox](./code-sandbox) | সবচেয়ে খারাপ code চললে কী হারাব? |
| [১৫. Browser](./browser) | শেষ উপায়, লেবেল ধরে |
| [১৬. A2A](./a2a) | দর্জির রসিদ |

## মিশ্র প্রশ্ন

**১. একটি tool ৪০ KB JSON ফেরায়, agent তার একটি সংখ্যা ব্যবহার করে। দুটি সমাধান?**

::: details উত্তর
Tool-টি শুধু সেই সংখ্যা ফেরাক ([অধ্যায় ১০](./tool-results))। কোনটি লাগবে আগে জানা না থাকলে পুরোটা ফাইলে, agent sandbox-এ code লিখে তুলে নেবে ([অধ্যায় ১৪](./code-sandbox))।
:::

**২. "এই tool শুধু manager-রা ব্যবহার করবেন", বর্ণনায় লেখা। যথেষ্ট?**

::: details উত্তর
না। Model অনুরোধ মানতেও পারে, না-ও পারে। Tool-এর code token-এর অধিকার দেখবে।
:::

**৩. সরকারি একটি site থেকে রোজ একটি PDF নামানো। Browser agent?**

::: details উত্তর
আগে দেখুন PDF-এর ঠিকানাটি স্থির কি না। হলে এক লাইনের `httpx.get`। Browser তো নয়ই, agent-ও নয়।
:::

**৪. MCP server-এর tool-এর বর্ণনা রাতারাতি বদলেছে। কী করবেন?**

::: details উত্তর
আঙুলের ছাপ মিলবে না, তাই tool-টি বন্ধ থাকবে। একজন নতুন লেখাটি পড়বেন, ঠিক হলে নতুন ছাপ রাখবেন।
:::

**৫. Sandbox-এ network বন্ধ। Agent-কে তবু দাম জানতে API ডাকতে হয়।**

::: details উত্তর
আলাদা একটি tool বাইরে থেকে দাম আনবে, চাবি থাকবে সেখানে। ফলটি বাক্সে ঢুকবে শুধু data হিসেবে।
:::

**৬. অন্য দলের agent-কে কাজ দিলাম, সে বলল "input required"। আমার agent-এর কী কী করার আছে?**

::: details উত্তর
জানা থাকলে একই `task_id` দিয়ে উত্তর। না জানলে নিজের মানুষকে জিজ্ঞেস। আর সময়সীমা পেরোলে বাতিল।
:::

## ছোট project: tool-এর গুদাম

`Shelf` নামে একটি class বানান, যেখানে tool জমা হয় তিনটি তথ্যসহ: কোন দলের, পড়ে না লেখে, আর চালু কি না। তারপর একজন মানুষের অধিকার দেখে তাঁর agent-কে ঠিক tool-গুলো দেয়, আর সতর্ক করে একই agent-এ খুব বেশি লেখার tool গেলে।

::: details সমাধান
```python
from dataclasses import dataclass
from toolkit import tool

@dataclass
class Entry:
    tool: object
    team: str
    writes: bool
    on: bool = True

class Shelf:
    def __init__(self):
        self.entries = {}

    def add(self, one, team, writes):
        if one.name in self.entries:
            raise ValueError(f"{one.name} is already on the shelf")
        self.entries[one.name] = Entry(one, team, writes)

    def for_person(self, teams, may_write, most_writes=2):
        chosen = [entry for entry in self.entries.values() if entry.on and entry.team in teams and (may_write or not entry.writes)]
        writing = [entry.tool.name for entry in chosen if entry.writes]
        if len(writing) > most_writes:
            print("careful, many writing tools:", writing)
        return [entry.tool for entry in chosen]

@tool
def get_order(order_id: int) -> str:
    """Read one order."""
    return "cake"

@tool
def cancel_order(order_id: int) -> str:
    """Cancel an order. This cannot be undone."""
    return "cancelled"

@tool
def pay_bill(bill_id: int) -> str:
    """Pay a supplier bill. This cannot be undone."""
    return "paid"

shelf = Shelf()
for one, team, writes in ((get_order, "shop", False), (cancel_order, "shop", True), (pay_bill, "money", True)):
    shelf.add(one, team, writes)

print([one.name for one in shelf.for_person({"shop"}, may_write=False)])
print([one.name for one in shelf.for_person({"shop", "money"}, may_write=True, most_writes=1)])
shelf.entries["pay_bill"].on = False
print([one.name for one in shelf.for_person({"money"}, may_write=True)])
```

```text [আউটপুট]
['get_order']
careful, many writing tools: ['cancel_order', 'pay_bill']
['get_order', 'cancel_order', 'pay_bill']
[]
```

শেষের `on = False` একটি **বন্ধের বোতাম**। কোনো tool বিগড়ালে code বদলে deploy না করেই সেটি তুলে নেওয়া যায় ([অধ্যায় ৪৩](./launch))।
:::

## নিজেকে জিজ্ঞেস করুন

- আমার agent-এর কোন tool-টি না থাকলেও চলত?
- সবচেয়ে বড় ফলটি কত token? জানি?
- বাইরের কোন লেখা আমার model সরাসরি পড়ে?

এবার [Part 3](./context-budget): এত হাতের ভিড়ে মাথা ঠান্ডা রাখা।
