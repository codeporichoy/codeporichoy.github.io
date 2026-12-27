-- বড় দোকান: ১ লাখ অতিথি, ১০ লাখ অর্ডার। "ডেটাবেস" বইয়ের গতির অধ্যায়গুলোর জন্য।
CREATE TABLE guests (
  id     int PRIMARY KEY,
  name   text NOT NULL,
  email  text NOT NULL,
  area   text NOT NULL
);
CREATE TABLE orders (
  id       int PRIMARY KEY,
  guest_id int NOT NULL,
  day      date NOT NULL,
  status   text NOT NULL,
  total    int NOT NULL
);
INSERT INTO guests
SELECT n, 'Guest ' || n, 'guest' || n || '@example.com',
       (ARRAY['Mirpur', 'Banani', 'Dhanmondi', 'Uttara', 'Gulshan'])[1 + n % 5]
FROM generate_series(1, 100000) AS n;
-- এলোমেলো, কিন্তু setseed থাকায় PostgreSQL 19-এ সবার একই। কম নম্বরের অতিথিরা বেশি আসেন, আসল দোকানের মতো।
SELECT setseed(0.42) \gset
INSERT INTO orders
SELECT n, 1 + floor(100000 * random() ^ 2)::int, date '2024-01-01' + n / 1000,
       CASE WHEN chance < 0.01 THEN 'due' WHEN chance < 0.06 THEN 'cancelled' ELSE 'paid' END,
       random(10, 1000)
FROM (SELECT n, random() AS chance FROM generate_series(1, 1000000) AS n) AS numbers;
VACUUM ANALYZE;
