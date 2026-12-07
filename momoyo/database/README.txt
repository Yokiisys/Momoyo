MOMOYO database
===============
schema.sql  = PostgreSQL tables for users, addresses, menu, orders (with delivery + payment), items,
              history, notifications, settings and slideshow. Works in Supabase (SQL Editor -> paste -> Run).

IMPORTANT: the website still saves data in the browser (localStorage). It does not talk to this
database yet. To use it you need a backend (Supabase, Firebase, or Node + PostgreSQL) that the
pages call instead of js/store.js. The tables already match the data the site uses.
