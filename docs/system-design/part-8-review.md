# 🛠 Part 8: Project ও Revision

সাতটি সমস্যা করলেন। এবার একটি নিজে, প্রথমে সমাধান না দেখে। ৪৫ মিনিটের ঘড়ি চালান।

## Project: Snake and Ladder

> "একটি সাপ-লুডু বানান। ১০০ ঘর, কয়েকটি সাপ আর মই, ২–৪ জন খেলোয়াড়, একটি ছক্কা। ঠিক ১০০-তে পৌঁছালে জয়। পরে দুটি ছক্কা, বা 'ছয় পড়লে আবার চাল' নিয়মও আসতে পারে।"

### ধাপ ১: নিজে ভাবুন

কোনগুলো class? কোন নিয়ম কোথায়? **বদলাতে পারে কোনটি?** পাঁচ মিনিট, কাগজে।

::: details আমার ভাবনা
- **Board:** আকার আর লাফ (সাপ, মই)। সাপ আর মই আলাদা class নয়, দুটোই "এখান থেকে ওখানে"। একটি `dict`-ই যথেষ্ট।
- **Game:** খেলোয়াড়দের জায়গা, পালা, জয়।
- **ছক্কা:** বদলাতে পারে, আর এলোমেলো, তাই **বাইরে থেকে** আসবে। নাহলে test-ই করা যাবে না।
- **"আবার চাল" নিয়ম:** বদলাতে পারে, একটি function।
:::

### ধাপ ২: Code

```python
import random

class Board:
    def __init__(self, size, jumps):
        for start, end in jumps.items():
            if not (1 <= start < size and 1 <= end <= size) or start == end:
                raise ValueError(f"bad jump {start}->{end}")
            if end in jumps:
                raise ValueError(f"{start}->{end} lands on another jump")
        self.size, self.jumps = size, jumps

    def move(self, position, steps):
        target = position + steps
        if target > self.size:
            return position
        return self.jumps.get(target, target)

class Game:
    def __init__(self, board, players, roll, again=lambda steps: False):
        self.board, self.players, self.roll, self.again = board, players, roll, again
        self.at, self.turn, self.winner = {p: 0 for p in players}, 0, None

    def play_turn(self):
        if self.winner:
            raise RuntimeError("the game is over")
        player = self.players[self.turn]
        while True:
            steps = self.roll()
            self.at[player] = self.board.move(self.at[player], steps)
            if self.at[player] == self.board.size:
                self.winner = player
            if self.winner or not self.again(steps):
                break
        self.turn = (self.turn + 1) % len(self.players)
        return player, steps, self.at[player]

board = Board(20, {3: 11, 18: 5})
fixed = iter([3, 4, 6, 5, 3, 6, 1, 5])
game = Game(board, ["mitu", "bhola"], roll=lambda: next(fixed))
while not game.winner:
    print(*game.play_turn())
print("winner:", game.winner)
```

```text [আউটপুট]
mitu 3 11
bhola 4 4
mitu 6 17
bhola 5 9
mitu 3 20
winner: mitu
```

ছক্কা বাইরে থেকে আসায় পুরো খেলাটি **আগে থেকে জানা** ফলে চালানো গেল। ৩-এ মই ধরে ১১, ১৮-তে পড়লে সাপ।

### ধাপ ৩: নতুন নিয়ম, পুরোনো code না ছুঁয়ে

```python
rng = random.Random(4)
two_dice = lambda: rng.randint(1, 6) + rng.randint(1, 6)
big = Board(100, {4: 25, 21: 39, 43: 76, 63: 80, 71: 92, 30: 7, 47: 15, 56: 19, 73: 51, 82: 42, 98: 55})

def play(limit=3000, **rules):
    game = Game(big, ["mitu", "bhola", "karim"], **rules)
    for turn in range(1, limit + 1):
        game.play_turn()
        if game.winner:
            return turn
    return None

def report(name, results):
    done = [r for r in results if r]
    print(f"{name:15} average {sum(done) // len(done):3} turns, never finished: {len(results) - len(done)} of {len(results)}")

report("one die", [play(roll=lambda: rng.randint(1, 6)) for _ in range(300)])
report("two dice", [play(roll=two_dice) for _ in range(300)])
report("six rolls again", [play(roll=lambda: rng.randint(1, 6), again=lambda s: s == 6) for _ in range(300)])

try:
    Board(20, {3: 11, 11: 2})
except ValueError as error:
    print("refused:", error)
```

```text [আউটপুট]
one die         average  84 turns, never finished: 0 of 300
two dice        average  55 turns, never finished: 21 of 300
six rolls again average  69 turns, never finished: 0 of 300
refused: 3->11 lands on another jump
```

`again=lambda s: s == 6`: এক লাইনে নতুন নিয়ম। আর ভুল board বানানোই যায় না।

`limit` কেন? দুই ছক্কায় সবচেয়ে কম পড়ে ২, তাই যিনি **৯৯-তে** দাঁড়ালেন তিনি আর কোনোদিন জিতবেন না। তিনজনই ৯৯-তে আটকালে খেলা অনন্তকাল চলবে। প্রথমবার `limit` ছাড়া লিখেছিলাম, program আর থামেনি! নতুন নিয়ম যোগ করতে code ছোঁয়া লাগেনি, কিন্তু **নিয়মটি পুরোনো নিয়মের সঙ্গে মেলে কি না** সেটি code বলে দেবে না, মেপে দেখতে হয়।

### নিজেকে নম্বর দিন

| প্রশ্ন | হ্যাঁ হলে |
| --- | --- |
| Code চলেছে? | ৩ |
| ছক্কা বাইরে থেকে দিয়েছেন? | ২ |
| সাপ আর মই-এর জন্য দুটি class বানাননি? | ১ |
| ১০০ পেরোলে কী হবে ভেবেছেন? | ২ |
| "ছয়ে আবার" যোগ করতে এক জায়গায় হাত? | ২ |

৭-এর বেশি হলে তৈরি। কম হলে কাল আবার, একই সমস্যা, শূন্য থেকে।

## আরও চর্চা

প্রতিটিতে আগে "কী বদলাতে পারে?" লিখুন:

- **Vending machine:** state + টাকার ভাংতি
- **LRU cache, মেয়াদসহ:** [Part 4](./part-4-review)-এ করেছেন, এবার না দেখে
- **Library:** Loan, জরিমানা, reservation-এর queue
- **দাবা:** প্রতিটি ঘুঁটির চাল, আর "রাজা বিপদে" পরীক্ষা
- **ATM:** state, নোট ভাঙানো (chain), দৈনিক সীমা

## মিশ্র প্রশ্ন

**১. `Dog` আর `Cat` class-এ শুধু `sound` আলাদা। দুটি class লাগবে?**

::: details উত্তর
না। একটি `Animal(name, sound)`। আচরণ আলাদা না হলে শুধু মান আলাদা রাখুন।
:::

**২. অর্ডারে `is_paid`, `is_sent`, `is_cancelled`। কী সমস্যা, কী করবেন?**

::: details উত্তর
আট জোড়ার অনেকগুলো অসম্ভব (sent + cancelled), তবু লেখা যায়। একটি state আর অনুমোদিত তীরের টেবিল।
:::

**৩. Test-এ "৩০ মিনিট পরে মেয়াদ শেষ" দেখতে ৩০ মিনিট লাগে।**

::: details উত্তর
সময়কে বাইরে থেকে দিন (`now` parameter বা একটি clock function)। ছক্কা, এলোমেলো, network-ও তাই।
:::

**৪. Seat নিতে lock দিলেন, দুটি app server চালু করতেই আবার দুজন এক seat।**

::: details উত্তর
`threading.Lock` এক process-এর। Database-এ শর্তসহ `UPDATE` আর বদলানো সারি গোনা, বা unique নিয়ম।
:::

**৫. (Part 5 থেকে) Splitwise-এর দুটি ফোন offline-এ খরচ যোগ করল। মিলবে?**

::: details উত্তর
হ্যাঁ, খরচের তালিকা শুধু বাড়ে, প্রতিটির নিজের id। দুটি set-এর যোগ, অর্থাৎ একটি CRDT। Balance তো হিসাব করা।
:::

**৬. (Part 7 থেকে) Observer আর queue-র মধ্যে কখন কোনটি?**

::: details উত্তর
একই process-এ, হারালে চলে বা সাথে সাথে লাগে: observer। আলাদা service, বা হারানো চলবে না: queue (outbox-সহ)।
:::

## রিভিশন

- [ ] সমস্যা পড়ে পাঁচ মিনিটে class আলাদা করতে পারি
- [ ] SOLID-এর পাঁচটি উদাহরণসহ বলতে পারি
- [ ] Strategy, state, observer ব্যথা দেখে চিনতে পারি
- [ ] Race condition ঘটাতে আর সারাতে পারি
- [ ] সময় আর এলোমেলো সব সময় বাইরে থেকে দিই

বাক্সের ভেতর দেখা শেষ। এবার সব মিলিয়ে বড় ছবি: [Part 9: বিখ্যাত Design](./interview-framework)।
