# Part 6 রিভিশন

> Tool থেকে agent, ছয়টি অধ্যায়, মিশিয়ে।

**১. Tool calling-এ function চালায় কে?**

::: details উত্তর
আপনার code। Model শুধু slip লেখে ([অধ্যায় ৩২](./tool-calling))।
:::

**২. Tool ভুল মান পেল। Exception ছুড়বেন?**

::: details উত্তর
না, পড়ার মতো লেখা হিসেবে ফেরত দিন, model শুধরে নেবে ([৩২](./tool-calling))।
:::

**৩. ১০ ধাপের agent, প্রতিটি ধাপ ৯৫% ঠিক। মোট?**

::: details উত্তর
প্রায় ৬০%। ধাপ কমান, মাঝে যাচাই রাখুন ([৩৩](./agent-loop))।
:::

**৪. একটিই app, তিনটি tool। MCP?**

::: details উত্তর
দরকার নেই। একাধিক app হলে তখন ([৩৪](./mcp))।
:::

**৫. পুরোনো আর নতুন ঠিকানা, দুটোই memory-তে। ঠিক করুন।**

::: details উত্তর
নতুনটি এলে পুরোনোটির `ended` বসান, পড়ার সময় শুধু চলতিটি ([৩৫](./memory))।
:::

**৬. "৫০০ টাকার বেশি ফেরত নয়" কোথায় লিখবেন?**

::: details উত্তর
Code-এ, `if` দিয়ে। Prompt-এ লেখা মানে অনুরোধ ([৩৬](./workflows))।
:::

**৭. LangGraph কখন সত্যিই কাজে লাগে?**

::: details উত্তর
কাজ থেমে থাকবে, মানুষ পরে উত্তর দেবেন, আর restart-এর পরেও চলতে হবে ([৩৭](./frameworks))।
:::

## ছোট project: অনুমতিওয়ালা সহকারী

[Agent loop](./agent-loop)-এ একটি নিয়ম যোগ করুন: কিছু tool চালানোর আগে মানুষের "হ্যাঁ" লাগবে। "না" হলে কারণটি model-এর কাছে ফেরত যাবে।

::: details সমাধান
```python
import json
from types import SimpleNamespace as Box

def guarded(tools, careful, approve, log):
    """Wrap run_tool: careful tools need a yes first."""
    def run(name, arguments):
        if name in careful:
            yes, why = approve(name, arguments)
            log.append((name, "approved" if yes else f"refused: {why}"))
            if not yes:
                return json.dumps({"error": f"A person said no: {why}. Do not try again. Tell the customer."})
        return json.dumps(tools[name](**json.loads(arguments)))
    return run

tools = {"order_status": lambda order_id: {"taka": 900}, "refund": lambda order_id, taka: {"sent": taka}}
log = []
rina = lambda name, arguments: (json.loads(arguments)["taka"] <= 1000, "too much money")
run = guarded(tools, careful={"refund"}, approve=rina, log=log)

print(run("order_status", '{"order_id": 1050}'))
print(run("refund", '{"order_id": 1050, "taka": 900}'))
print(run("refund", '{"order_id": 1050, "taka": 90000}'))
print(log)
```

```text [আউটপুট]
{"taka": 900}
{"sent": 900}
{"error": "A person said no: too much money. Do not try again. Tell the customer."}
[('refund', 'approved'), ('refund', 'refused: too much money')]
```

`careful` তালিকাটি code-এ, model সেটি দেখেও না, বদলাতেও পারে না। আর `log` থেকে পরে বলা যায় কে কী অনুমতি দিয়েছিলেন।
:::
