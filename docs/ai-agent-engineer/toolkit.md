# ৩. Function থেকে tool

> **এই অধ্যায় শেষে পারবেন:** যেকোনো Python function-কে এক লাইনে tool বানাতে, যেখানে ভুল argument এলে program ভাঙে না, model শুধরে নেয়।
>
> **আগে জানা দরকার:** [প্রথম agent](./first-agent), Python-এর [type hint](/python/) আর decorator-এর ধারণা

## গল্প দিয়ে শুরু

প্রথম অধ্যায়ে প্রতিটি tool-এর পরিচয়পত্র হাতে লিখেছি। করিম দশটি tool বানালেন। একদিন `order_status`-এ একটি নতুন input যোগ করলেন, পরিচয়পত্রে লিখতে ভুলে গেলেন। Model জানলই না নতুন জিনিসটি আছে। দুই জায়গায় একই কথা লিখলে একদিন দুটি আলাদা হবেই।

সমাধান: function-টিই সত্য, পরিচয়পত্র তার **থেকে তৈরি হবে**।

## সহজ করে ভাবুন: দোকানের সামনের কাগজ

দোকানের দরজায় লেখা "এখানে কেক পাওয়া যায়, নাম আর পরিমাণ বলুন।" কাগজটি রিনা হাতে না লিখে যদি রান্নাঘরের খাতা থেকে নিজে ছাপা হয়, খাতা বদলালেই কাগজ বদলায়। আর দরজায় একজন দারোয়ান, যিনি "মাইনাস তিনটি কেক" শুনলে ভেতরে ঢুকতে দেন না, হেসে বলেন, "এক বা তার বেশি বলুন।"

দারোয়ান হলো **যাচাই** (validation)।

## কোডে দেখি

### ১. `toolkit.py`

```python [toolkit.py]
import inspect
import json
from pydantic import ValidationError, create_model

class Tool:
    """A Python function, plus the card that the model reads."""

    def __init__(self, function):
        self.function, self.name = function, function.__name__
        inputs = {name: (p.annotation, ... if p.default is p.empty else p.default)
                  for name, p in inspect.signature(function).parameters.items()}
        self.inputs = create_model(self.name, __config__={"extra": "forbid"}, **inputs)

    def card(self):
        return {"type": "function", "function": {
            "name": self.name, "description": inspect.getdoc(self.function), "parameters": self.inputs.model_json_schema()}}

    def __call__(self, arguments):
        """Take the JSON text of the model, give text back. Never raises."""
        try:
            checked = self.inputs.model_validate_json(arguments or "{}")
            result = self.function(**{name: getattr(checked, name) for name in self.inputs.model_fields})
        except ValidationError as problem:
            result = {"error": "; ".join(f"{'.'.join(map(str, e['loc'])) or 'arguments'}: {e['msg']}" for e in problem.errors())}
        except Exception as problem:
            result = {"error": f"{type(problem).__name__}: {problem}"}
        return result if isinstance(result, str) else json.dumps(result, ensure_ascii=False, default=str)

def tool(function):
    return Tool(function)
```

তিনটি জিনিস খেয়াল করুন: `create_model` type hint পড়ে যাচাইয়ের নিয়ম বানায়, docstring হয়ে যায় বর্ণনা, আর `__call__` থেকে **কখনো exception বেরোয় না**।

### ২. ব্যবহার

```python
import json
from typing import Annotated, Literal
from pydantic import Field
from toolkit import tool

@tool
def bake(item: Literal["cake", "bun"], pieces: Annotated[int, Field(ge=1, le=50, description="how many")], note: str = "") -> dict:
    """Ask the kitchen to bake something. Use it only after the customer has said yes."""
    return {"ready_in_minutes": 20 + pieces, "item": item, "note": note}

print(json.dumps(bake.card()["function"], indent=1))
```

```text [আউটপুট]
{
 "name": "bake",
 "description": "Ask the kitchen to bake something. Use it only after the customer has said yes.",
 "parameters": {
  "additionalProperties": false,
  "properties": {
   "item": {
    "enum": [
     "cake",
     "bun"
    ],
    "title": "Item",
    "type": "string"
   },
   "pieces": {
    "description": "how many",
    "maximum": 50,
    "minimum": 1,
    "title": "Pieces",
    "type": "integer"
   },
   "note": {
    "default": "",
    "title": "Note",
    "type": "string"
   }
  },
  "required": [
   "item",
   "pieces"
  ],
  "title": "bake",
  "type": "object"
 }
}
```

`enum`, `minimum`, `maximum`, `required`, সব নিজে থেকে এসেছে। Model এগুলো পড়েই ঠিক argument লেখে।

### ৩. দারোয়ানকে পরীক্ষা

```python
for arguments in ('{"item": "cake", "pieces": 3}', '{"item": "pizza", "pieces": 3}', '{"item": "bun", "pieces": -3, "sugar": 2}', '{"item": "bun", "pieces":'):
    print(bake(arguments))
```

```text [আউটপুট]
{"ready_in_minutes": 23, "item": "cake", "note": ""}
{"error": "item: Input should be 'cake' or 'bun'"}
{"error": "pieces: Input should be greater than or equal to 1; sugar: Extra inputs are not permitted"}
{"error": "arguments: Invalid JSON: EOF while parsing a value at line 1 column 25"}
```

প্রতিটি ভুলের জবাবে লেখা আছে **কী ঠিক হবে**। এটি মানুষের জন্য নয়, model-এর জন্য লেখা। পরের পালায় সে শুধরে পাঠাবে।

### ৪. আসল model শুধরায় তো?

Model-কে ইচ্ছা করে নিয়মের বাইরে কিছু চাই:

```python
from llm import chat

messages = [{"role": "user", "content": "I already said yes: bake 80 buns for the school. If one order is too big, split it."}]
for turn in range(4):
    message = chat(messages, tools=[bake.card()]).choices[0].message
    if not message.tool_calls:
        print("answer:", message.content)
        break
    messages.append(message)
    for call in message.tool_calls:
        result = bake(call.function.arguments)
        print(call.function.arguments, "->", result)
        messages.append({"role": "tool", "tool_call_id": call.id, "content": result})
```

```text [নমুনা আউটপুট]
{"item":"bun","pieces":40,"note":"For the school"} -> {"ready_in_minutes": 60, "item": "bun", "note": "For the school"}
{"item":"bun","pieces":40,"note":"For the school"} -> {"ready_in_minutes": 60, "item": "bun", "note": "For the school"}
answer: I've split the order into two batches of 40 buns each to ensure they are baked efficiently. Both orders will be ready in 60 minutes.
```

## বলুন তো, এই পরিচয়পত্রে কী সমস্যা?

```python
@tool
def process(data: str, flag: bool = False) -> str:
    """Processes data."""
    return "ok"
```

::: details উত্তর দেখুন
সবকিছু। নামে বোঝা যায় না কী করে, বর্ণনা নামটিই আবার বলেছে, `data` কোন আকারে জানা নেই, `flag` দিলে কী হয় জানা নেই। নতুন সহকর্মীকে শুধু এই কাগজটি দিলে তিনি কাজ করতে পারতেন? না পারলে model-ও পারবে না। [অধ্যায় ৯](./tool-design) পুরোটাই এ নিয়ে।
:::

## সাধারণ ভুল

**১. Type hint না দেওয়া।** `def f(x)` হলে model জানে না x সংখ্যা না লেখা। আমাদের `Tool` তখন বানাতেই গিয়ে থামবে, আর সেটি ভালো।

**২. পুরো traceback model-কে পাঠানো।** ভেতরের path, কখনো চাবি পর্যন্ত বেরিয়ে যায়, আর শত শত token নষ্ট। এক লাইনের বার্তা যথেষ্ট, পুরোটা নিজের log-এ রাখুন।

**৩. `**kwargs` নেওয়া tool।** Model বানানো নামে argument পাঠাবে, আপনি টেরও পাবেন না। `extra: forbid` সেটি ধরে।

## পাঁচ লাইনে সারাংশ

1. Function-ই সত্য, পরিচয়পত্র তার থেকে তৈরি।
2. Type hint হয় নিয়ম, docstring হয় বর্ণনা।
3. Argument আগে যাচাই, পরে চালানো।
4. Tool থেকে exception বেরোয় না, লেখা বেরোয়।
5. Error বার্তা model-এর জন্য লেখা: কী ভুল, কী হলে ঠিক।

## নিজেকে যাচাই করুন

**১. Provider-দের অনেকে "strict" mode দেয়, যেখানে argument সবসময় schema মেনে আসে। তবু নিজে যাচাই কেন?**

::: details উত্তর
Schema বলে "সংখ্যা", বলে না "এই অর্ডার নম্বর আছে" বা "এই গ্রাহকের"। ব্যবসার নিয়ম আপনার code-এই থাকে। তা ছাড়া strict mode-এ সব নিয়ম (যেমন সর্বোচ্চ মান) সব provider মানে না।
:::

**২. `note: str = ""` থাকায় model কি note দিতে বাধ্য?**

::: details উত্তর
না, `required` তালিকায় নেই। Default মান দেওয়া মানে "না দিলেও চলে"।
:::

## হাতে-কলমে

`Tool`-এ একটি জিনিস নেই: কতক্ষণ চলল। `timed(tool)` লিখুন যা একই নাম ও card রেখে প্রতিটি ডাকের সময় একটি তালিকায় জমায়। ঘড়ি বাইরে থেকে দেওয়া যাবে।

::: details সমাধান
```python
import time

def timed(one, log, clock=time.perf_counter):
    def call(arguments):
        start = clock()
        result = one(arguments)
        log.append((one.name, clock() - start))
        return result
    call.name, call.card = one.name, one.card
    return call

ticks, log = iter([0.0, 1.5]), []
slow = timed(bake, log, clock=lambda: next(ticks))
print(slow('{"item": "bun", "pieces": 2}'), slow.name, log)
```

```text [আউটপুট]
{"ready_in_minutes": 22, "item": "bun", "note": ""} bake [('bake', 1.5)]
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- পরিচয়পত্র হাতে লিখলে কী বিপদ?
- দারোয়ান কী কী ধরে?
- Error বার্তা কার জন্য লেখা?
