-- =====================================================================
-- MOMOYO database schema (PostgreSQL / Supabase compatible)
-- Mirrors the data the website currently keeps in localStorage.
-- NOTE: the website does NOT connect to this yet. See database/README.txt
-- =====================================================================

CREATE TABLE users (
  id            BIGSERIAL PRIMARY KEY,
  username      VARCHAR(60)  NOT NULL UNIQUE,
  name          VARCHAR(80)  NOT NULL,
  email         VARCHAR(120),
  phone         VARCHAR(20),
  password_hash TEXT         NOT NULL,          -- store a bcrypt/argon2 hash, never plain text
  role          VARCHAR(10)  NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin')),
  blocked       BOOLEAN      NOT NULL DEFAULT FALSE,
  joined_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- saved delivery addresses (the site keeps the latest one per customer)
CREATE TABLE addresses (
  id        BIGSERIAL PRIMARY KEY,
  user_id   BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  street    VARCHAR(80)  NOT NULL,
  barangay  VARCHAR(50)  NOT NULL,
  city      VARCHAR(50)  NOT NULL,
  landmark  VARCHAR(100),
  lat       NUMERIC(9,6),
  lng       NUMERIC(9,6),
  is_default BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE categories (
  id    VARCHAR(30) PRIMARY KEY,
  name  VARCHAR(60) NOT NULL,
  emoji VARCHAR(8)
);

CREATE TABLE menu_items (
  id          VARCHAR(40) PRIMARY KEY,
  category_id VARCHAR(30) NOT NULL REFERENCES categories(id),
  name        VARCHAR(80) NOT NULL,
  price       NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  discount    NUMERIC(5,2)  NOT NULL DEFAULT 0 CHECK (discount BETWEEN 0 AND 100),  -- percent
  image       TEXT,
  limited     BOOLEAN NOT NULL DEFAULT FALSE,   -- limited edition
  available   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE orders (
  id              VARCHAR(24) PRIMARY KEY,                -- e.g. MYO-20261206-001
  user_id         BIGINT REFERENCES users(id) ON DELETE SET NULL,
  customer_name   VARCHAR(80) NOT NULL,
  phone           VARCHAR(20) NOT NULL,
  order_type      VARCHAR(10) NOT NULL CHECK (order_type IN ('pickup','preorder','delivery')),
  pickup_date     DATE,
  pickup_time     VARCHAR(30),
  note            VARCHAR(200),
  subtotal        NUMERIC(10,2) NOT NULL,
  delivery_fee    NUMERIC(10,2) NOT NULL DEFAULT 0,
  total           NUMERIC(10,2) NOT NULL,
  status          VARCHAR(12) NOT NULL DEFAULT 'Pending'
                  CHECK (status IN ('Pending','Preparing','Ready','Delivering','Completed','Cancelled')),
  -- payment
  pay_method      VARCHAR(8)  NOT NULL DEFAULT 'cash' CHECK (pay_method IN ('cash','cod','gcash','maya')),
  pay_status      VARCHAR(10) NOT NULL DEFAULT 'unpaid' CHECK (pay_status IN ('unpaid','verifying','paid','rejected')),
  pay_reference   VARCHAR(30),
  pay_proof       TEXT,                                   -- screenshot (or a storage URL)
  -- delivery address snapshot (copied so later profile edits don't change old orders)
  del_street      VARCHAR(80),
  del_barangay    VARCHAR(50),
  del_city        VARCHAR(50),
  del_landmark    VARCHAR(100),
  del_lat         NUMERIC(9,6),
  del_lng         NUMERIC(9,6),
  is_demo         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (order_type <> 'delivery' OR (del_street IS NOT NULL AND del_barangay IS NOT NULL AND del_city IS NOT NULL))
);
CREATE INDEX idx_orders_user    ON orders(user_id);
CREATE INDEX idx_orders_status  ON orders(status);
CREATE INDEX idx_orders_created ON orders(created_at DESC);

CREATE TABLE order_items (
  id            BIGSERIAL PRIMARY KEY,
  order_id      VARCHAR(24) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id  VARCHAR(40) REFERENCES menu_items(id) ON DELETE SET NULL,
  name          VARCHAR(80) NOT NULL,            -- snapshot of the name/price at order time
  unit_price    NUMERIC(10,2) NOT NULL,
  original_price NUMERIC(10,2),
  qty           INT NOT NULL CHECK (qty > 0),
  category_id   VARCHAR(30)
);
CREATE INDEX idx_items_order ON order_items(order_id);

CREATE TABLE order_history (
  id        BIGSERIAL PRIMARY KEY,
  order_id  VARCHAR(24) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status    VARCHAR(12) NOT NULL,
  at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id        BIGSERIAL PRIMARY KEY,
  audience  VARCHAR(10) NOT NULL DEFAULT 'admin' CHECK (audience IN ('admin','customer')),
  user_id   BIGINT REFERENCES users(id) ON DELETE CASCADE,   -- set when audience = 'customer'
  type      VARCHAR(20) NOT NULL DEFAULT 'order',
  title     VARCHAR(120) NOT NULL,
  body      VARCHAR(300),
  order_id  VARCHAR(24) REFERENCES orders(id) ON DELETE SET NULL,
  is_read   BOOLEAN NOT NULL DEFAULT FALSE,
  at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- one row of store settings (name, hours, delivery, GCash/Maya numbers, links...)
CREATE TABLE settings (
  id               INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  store_name       VARCHAR(30) NOT NULL DEFAULT 'MOMOYO',
  tagline          VARCHAR(50),
  phone            VARCHAR(30),
  email            VARCHAR(60),
  address          VARCHAR(120),
  opens            TIME NOT NULL DEFAULT '10:00',
  closes           TIME NOT NULL DEFAULT '21:00',
  accept_orders    BOOLEAN NOT NULL DEFAULT TRUE,
  prep_minutes     INT NOT NULL DEFAULT 15,
  announcement     VARCHAR(120),
  delivery_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  delivery_fee     NUMERIC(10,2) NOT NULL DEFAULT 0,
  gcash_number     VARCHAR(20), gcash_name VARCHAR(40),
  maya_number      VARCHAR(20), maya_name  VARCHAR(40),
  facebook TEXT, instagram TEXT, tiktok TEXT, youtube TEXT,
  logo_url TEXT, home_hero_url TEXT
);

CREATE TABLE slides (
  id        BIGSERIAL PRIMARY KEY,
  image_url TEXT NOT NULL,
  caption   VARCHAR(40),
  position  INT NOT NULL DEFAULT 0
);

-- ---------- starter data ----------
INSERT INTO settings (id, store_name, tagline, address) VALUES (1, 'MOMOYO', 'Japanese Milk Tea & Desserts', 'Sandawa Branch');

INSERT INTO categories (id, name, emoji) VALUES
  ('icecream','Ice Cream','🍦'),('milktea','Milk Tea','🧋'),('dessert','Desserts','🍰');

-- Create the admin account from your app/server with a properly hashed password, e.g.:
-- INSERT INTO users (username,name,password_hash,role) VALUES ('admin','Admin','<bcrypt hash>','admin');

-- ---------- handy reports (what the admin dashboard shows) ----------
-- Sales per day:
--   SELECT created_at::date d, COUNT(*) orders, SUM(total) revenue FROM orders WHERE status <> 'Cancelled' GROUP BY 1 ORDER BY 1;
-- Top selling items:
--   SELECT name, SUM(qty) sold, SUM(qty*unit_price) revenue FROM order_items JOIN orders o ON o.id=order_id WHERE o.status<>'Cancelled' GROUP BY name ORDER BY sold DESC LIMIT 10;
-- Online payments waiting for verification:
--   SELECT id, customer_name, total, pay_method, pay_reference FROM orders WHERE pay_status='verifying';
