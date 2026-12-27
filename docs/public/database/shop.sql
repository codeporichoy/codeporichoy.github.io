-- রিনার দোকান: "ডেটাবেস" বইয়ের নমুনা ডেটা। https://codeporichoy.github.io/database/
CREATE TABLE guests (
  id     int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name   text NOT NULL,
  area   text,
  joined date NOT NULL
);
CREATE TABLE items (
  id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  text NOT NULL UNIQUE,
  kind  text NOT NULL,
  price int  NOT NULL CHECK (price > 0)
);
CREATE TABLE orders (
  id       int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  guest_id int REFERENCES guests,
  day      date NOT NULL,
  status   text NOT NULL DEFAULT 'paid'
);
CREATE TABLE order_lines (
  order_id int NOT NULL REFERENCES orders,
  item_id  int NOT NULL REFERENCES items,
  qty      int NOT NULL CHECK (qty > 0),
  price    int NOT NULL,
  PRIMARY KEY (order_id, item_id)
);
INSERT INTO guests (name, area, joined) VALUES
  ('Mitu',  'Mirpur',    '2026-01-05'),
  ('Bhola', 'Banani',    '2026-01-12'),
  ('Karim', 'Mirpur',    '2026-02-03'),
  ('Tuhin', 'Dhanmondi', '2026-02-20'),
  ('Nadia', NULL,        '2026-03-01'),
  ('Salma', 'Banani',    '2026-03-15');
INSERT INTO items (name, kind, price) VALUES
  ('milk tea',    'drink', 20),
  ('lemon tea',   'drink', 25),
  ('coffee',      'drink', 60),
  ('samosa',      'snack', 10),
  ('bun',         'snack', 15),
  ('cake',        'snack', 80),
  ('mango juice', 'drink', 70);
INSERT INTO orders (guest_id, day, status) VALUES
  (1,    '2026-04-01', 'paid'),
  (2,    '2026-04-01', 'paid'),
  (NULL, '2026-04-01', 'paid'),
  (1,    '2026-04-02', 'paid'),
  (3,    '2026-04-02', 'paid'),
  (4,    '2026-04-02', 'cancelled'),
  (1,    '2026-04-03', 'paid'),
  (2,    '2026-04-03', 'paid'),
  (5,    '2026-04-04', 'paid'),
  (3,    '2026-04-04', 'due');
INSERT INTO order_lines (order_id, item_id, qty, price) VALUES
  (1, 1, 2, 20), (1, 4, 2, 10),
  (2, 3, 1, 60),
  (3, 1, 1, 20), (3, 5, 1, 15),
  (4, 2, 1, 25), (4, 6, 1, 80),
  (5, 1, 3, 20), (5, 4, 3, 10),
  (6, 6, 1, 80),
  (7, 1, 1, 20),
  (8, 3, 2, 60), (8, 5, 2, 15),
  (9, 2, 2, 25),
  (10, 1, 2, 20), (10, 6, 2, 80);
