# ৫৩. LLD ১: Tic-Tac-Toe

> **এই অধ্যায় শেষে পারবেন:** একটি ছোট খেলা থেকে LLD-র পুরো পথটি হাঁটতে: প্রশ্ন, class, code, আর n×n পর্যন্ত বাড়ানো।
>
> **আগে জানা দরকার:** [LLD কী](./lld-intro)

## গল্প দিয়ে শুরু

মিতু আর ভোলা কাকা দোকানের ধুলোমাখা টেবিলে আঙুল দিয়ে কাটাকুটি খেলছেন। নিয়ম সবাই জানে, তাই interview-এর প্রথম প্রশ্ন হিসেবে এটি প্রিয়: সমস্যা বুঝতে সময় যায় না, **সাজানো** দেখা যায়।

## সহজ করে ভাবুন: আগে প্রশ্ন

| প্রশ্ন | ধরে নিলাম |
| --- | --- |
| শুধু ৩×৩? | না, n×n, আর পরপর n টি লাগবে |
| কয়জন? | দুজন, পরে বেশি হতে পারে |
| Computer-ও খেলবে? | হ্যাঁ, পরে যোগ করা যাবে এমন |
| Undo? | থাকলে ভালো |

```mermaid
classDiagram
  class Game {
    +play(row, col)
    +winner
  }
  class Board {
    +place(row, col, mark)
    +is_full()
  }
  class Player {
    <<protocol>>
    +choose(board) tuple
  }
  Game *-- Board
  Game --> "2" Player
  Player <|.. Human
  Player <|.. Bot
```

## কোডে দেখি

### ১. Board: নিজের নিয়ম নিজে জানে

জিতল কি না দেখতে প্রতিবার পুরো board ঘাঁটা যায়, O(n²)। চালাক উপায়: প্রতিটি সারি, কলাম, কোণের **গোনা** রাখা। শেষ চালে শুধু সেগুলো দেখলেই হয়, O(1):

```python
from collections import Counter

class IllegalMove(Exception):
    pass

class Board:
    def __init__(self, size=3):
        self.size, self.cells, self.lines = size, {}, Counter()

    def _lines_through(self, row, col):
        yield "row", row
        yield "col", col
        if row == col:
            yield "diagonal", 0
        if row + col == self.size - 1:
            yield "diagonal", 1

    def place(self, row, col, mark):
        if not (0 <= row < self.size and 0 <= col < self.size):
            raise IllegalMove("outside the board")
        if (row, col) in self.cells:
            raise IllegalMove("already taken")
        self.cells[row, col] = mark
        won = False
        for line in self._lines_through(row, col):
            self.lines[mark, line] += 1
            won |= self.lines[mark, line] == self.size
        return won

    def remove(self, row, col):
        mark = self.cells.pop((row, col))
        for line in self._lines_through(row, col):
            self.lines[mark, line] -= 1

    def free(self):
        return [(r, c) for r in range(self.size) for c in range(self.size) if (r, c) not in self.cells]

    def __str__(self):
        return "\n".join(" ".join(self.cells.get((r, c), ".") for c in range(self.size)) for r in range(self.size))
```

### ২. Game: পালা আর ফল

```python
class Game:
    def __init__(self, marks="XO", size=3):
        self.board, self.marks, self.history = Board(size), marks, []
        self.winner = None

    @property
    def turn(self):
        return self.marks[len(self.history) % len(self.marks)]

    @property
    def over(self):
        return self.winner is not None or not self.board.free()

    def play(self, row, col):
        if self.over:
            raise IllegalMove("the game is over")
        mark = self.turn
        if self.board.place(row, col, mark):
            self.winner = mark
        self.history.append((row, col))
        return self

    def undo(self):
        self.board.remove(*self.history.pop())
        self.winner = None

game = Game()
for move in [(0, 0), (1, 1), (0, 1), (2, 2)]:
    game.play(*move)
try:
    game.play(1, 1)
except IllegalMove as error:
    print("refused:", error, "| still", game.turn, "to move")
game.play(0, 2)
print(game.board)
print("winner:", game.winner)
```

```text [আউটপুট]
refused: already taken | still X to move
X X X
. O .
. . O
winner: X
```

ভুল চালে পালা বদলায়নি, কারণ `history`-তে যোগ হয় সবকিছু সফল হলে। পালাও আলাদা রাখিনি, `history` থেকে হিসাব করা, তাই undo-তে ভুলে যাওয়ার কিছু নেই।

### ৩. বাড়ানো: একটি bot

```python
def best_move(game):
    me = game.turn
    def score():
        if game.winner:
            return 1 if game.winner == me else -1
        if game.over:
            return 0
        results = []
        for move in game.board.free():
            game.play(*move)
            results.append(score())
            game.undo()
        return max(results) if game.turn == me else min(results)
    def value(move):
        game.play(*move)
        result = score()
        game.undo()
        return result
    return max(game.board.free(), key=value)

game = Game()
for move in [(0, 0), (1, 1), (0, 1)]:
    game.play(*move)
print("O must block at", best_move(game))
```

```text [আউটপুট]
O must block at (0, 2)
```

`Game`-এর একটি লাইনও না বদলে bot এল, কারণ `play` আর `undo` আগেই পরিষ্কার ছিল। Algorithm-টির নাম **minimax**: আমি সেরাটি নিই, ধরে নিই অপর জনও সেরাটিই নেবে।

### ৪. বড় board, তিন খেলোয়াড়

```python
game = Game(marks="XOZ", size=4)
for move in [(0, 0), (1, 0), (2, 0), (0, 1), (1, 1), (2, 1), (0, 2), (1, 2), (3, 0), (0, 3)]:
    game.play(*move)
print(game.board)
print("winner:", game.winner)
```

```text [আউটপুট]
X X X X
O O O .
Z Z . .
Z . . .
winner: X
```

শুরুতে `3` আর `"XO"` code-এ গেঁথে না রাখার ফল।

## Interviewer-এর পরের প্রশ্ন

- **"Online-এ দুজন?"** প্রতিটি খেলা একটি id, চাল আসে WebSocket-এ, server-এ `Game`-ই সত্য। Client-কে বিশ্বাস নয়।
- **"একসাথে দুজন চাল দিলে?"** প্রতি `Game`-এ একটি lock, বা প্রতিটি চালে "আমি N নম্বর চাল দিচ্ছি", না মিললে ফেরত ([optimistic](./transactions))।
- **"হাজার×হাজার, পরপর ৫টি?"** এই গোনা তখন চলে না। শেষ চাল থেকে চার দিকে সর্বোচ্চ ৪ ঘর হেঁটে গুনুন, তবু O(1)।

## বলুন তো, কী হবে?

```python
game = Game()
for move in [(0, 0), (1, 0), (0, 1), (1, 1), (0, 2)]:
    game.play(*move)
print(game.winner, game.over)
game.undo()
print(game.winner, game.over, game.turn)
```

::: details উত্তর দেখুন
```text [আউটপুট]
X True
None False X
```

X জিতল, undo-তে জয় ফিরে গেল, আর আবার X-এর পালা। তিনটিই ঠিক, কারণ আলাদা কোনো "পালা" মনে রাখতে হয়নি।
:::

## সাধারণ ভুল

**১. `check_winner`-এ আটটি `if`।** ৩×৩-এ চলে, ৪×৪ বললেই সব আবার।

**২. `print` আর `input` `Game`-এর ভেতরে।** Web-এ আর test-এ চলবে না। খেলার নিয়ম আর পর্দা আলাদা।

**৩. ভুল চালে `return False`, আর caller সেটি দেখতে ভুলে গেল।** Exception দিন, চুপচাপ এগোনো অসম্ভব।

## পাঁচ লাইনে সারাংশ

1. আগে প্রশ্ন, তারপর class।
2. Board জানে ঘর, Game জানে পালা।
3. গোনা রেখে জয় O(1)-এ।
4. যা হিসাব করা যায় তা আলাদা জমাবেন না।
5. পর্দা আর নিয়ম আলাদা।

## নিজেকে যাচাই করুন

**১. `Player` class লাগলই না কেন?**

::: details উত্তর
এখনো তার কোনো আচরণ নেই, শুধু একটি চিহ্ন। নাম, স্কোর, bot এলে তখন।
:::

**২. Minimax বড় board-এ?**

::: details উত্তর
৪×৪-এই খুব ধীর। Alpha-beta pruning আর গভীরতার সীমা লাগে।
:::

**৩. খেলা জমিয়ে রাখব কীভাবে?**

::: details উত্তর
শুধু `history`। Board চালগুলো থেকে আবার বানানো যায়, এটিই ছোট [event sourcing](./event-driven)।
:::

## হাতে-কলমে

`replay(history)` লিখুন: চালের তালিকা থেকে একটি নতুন `Game`। তারপর প্রমাণ করুন board হুবহু মেলে।

::: details সমাধান
```python
def replay(history, **options):
    game = Game(**options)
    for move in history:
        game.play(*move)
    return game

original = replay([(0, 0), (1, 1), (2, 2)])
print(replay(original.history).board.cells == original.board.cells)
```

```text [আউটপুট]
True
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- জয় O(1)-এ কীভাবে?
- পালা আলাদা না রাখায় কী লাভ?
- Online করতে কোথায় হাত দিতে হবে?
