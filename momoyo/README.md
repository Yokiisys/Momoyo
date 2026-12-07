# MOMOYO website

Plain HTML / CSS / JavaScript. No install, no build step.

## How to open it in VS Code
1. In VS Code: **File → Open Folder…** and choose this `momoyo` folder.
2. Install the **Live Server** extension, right-click `index.html` → **Open with Live Server** (recommended).
   Double-clicking `index.html` also works in Chrome/Edge.
3. To try the admin panel and the customer site at the same time, open them in two browser tabs.

## Pages
| File | What it is |
|---|---|
| `index.html` | Landing page (slideshow, features, how-to, about, contact, log in / sign up pop-up) |
| `home.html` | Customer site: home dashboard, menu, cart, checkout, my orders, about, contact |
| `admin.html` | Admin panel (dashboard, orders, menu management, users, reports, notifications, settings) |

## Logins
- **Admin:** username `admin`, password `MomoyoAdmin@2026` (change it in Admin → Settings → Admin password).
- **Customers:** create an account with Sign Up. Password needs 8+ characters, a letter, a number and a special character.

## How the data works
Orders, accounts, menu and settings are saved in the browser (localStorage), shared by the customer site and
admin panel, so the admin sees new orders live. Use **Admin → Settings → Data → Load sample data** to preview
the charts, and "Remove sample data" to clear it.
This is a front-end prototype: it only works on one browser/computer. For real customers on different devices
(and real online payments such as GCash/Maya) you will need a backend/database.

## Folder layout
`css/` styles · `js/` code (`store.js` data, `auth.js` login, `ui.js` shared UI, `landing.js`, `customer.js`, `admin*.js`, `charts.js`) · `images/` photos + logo

## Checkout, delivery & payments
- A **Checkout bar** appears at the bottom whenever the cart has items (and the cart drawer says "Proceed to Checkout").
- Checkout offers **Pickup, Pre-Order or Delivery**. Delivery asks for house/street, barangay, city, an optional landmark
  and an optional **"Use my current location"** GPS pin. The address is saved to the customer's profile for next time.
- Payment: **Cash on Pickup / Cash on Delivery**, or **GCash / Maya**. Online payment is manual: the customer sends the
  amount to your number and types the reference number (optionally a screenshot); you verify it in **Admin → Orders**
  and press *Mark as paid*. There is no payment gateway, and Card is shown as "Coming soon".
- **Admin → Settings → Delivery & Payments:** turn delivery on/off, set the delivery fee (default ₱0) and enter your
  GCash/Maya numbers. GCash/Maya stay unavailable at checkout until a number is entered.
- **Admin → Orders:** Delivery type and payment filters, address + "Open in Google Maps" + "Copy address", payment status,
  reference number and screenshot. Delivery orders use the flow Pending → Preparing → Delivering → Completed.
  The dashboard, reports and CSV export include delivery and payment data.
