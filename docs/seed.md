# Demo seed

`server/scripts/seed.js` creates synthetic demo data for **development and demo databases only**.
It is insert-only: it never updates, drops or deletes anything.

## What it creates

| Data     | Count | Notes                                                                                                                                          |
| -------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Users    | 4     | Admin, two procurement officers, approver; all `ACTIVE`, `isDemoAccount: true`, emails at `vendorflow.example`                                 |
| Vendors  | 8     | 7 active, 1 archived (`VEN-008`)                                                                                                               |
| Products | 24    | 3 per vendor; GST-style rates 0%, 5%, 12%, 18%, 28%; 7 at or below their reorder level; 1 archived (`MOP-STD-01`); 3 under the archived vendor |

No purchase orders or activity-log entries are created.

## Safeguards (checked in this order; on any refusal nothing is written)

1. `NODE_ENV=production` refuses.
2. The `--confirm` flag is required.
3. `MONGODB_URI`, `SEED_DB_NAME` and the four passwords (12+ characters, at most 72 bytes) must
   all be set.
4. The connected database name must equal `SEED_DB_NAME`. Put the database name in
   `MONGODB_URI` (for example `...mongodb.net/vendorflow_dev?...`). Without one the driver uses
   `test`, which will not match.
5. Conflict check: if a seed email belongs to a non-demo user, a seed vendor code was not created
   by the demo admin, or a seed SKU belongs to another vendor, the seed refuses and lists the
   conflicts. It never overwrites such records or attaches demo data to them.

## Rerun behaviour

Records that already exist are left exactly as they are: user passwords, roles and statuses,
product stock and vendor links, and vendor and product details. Only missing seed records are
created, so a rerun after a partial seed fills the gaps. Changing a `SEED_*_PASSWORD` therefore
does **not** change an existing demo user's password.

Output is counts only. Passwords, hashes and connection strings are never printed; credentials in
an error message are replaced with `<credentials>`.

## Running it

In `server/.env` (never committed):

```
NODE_ENV=development
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/vendorflow_dev?retryWrites=true&w=majority
SEED_DB_NAME=vendorflow_dev
SEED_ADMIN_PASSWORD=<private, 12+ characters>
SEED_OFFICER_PASSWORD=<12+ characters>
SEED_OFFICER2_PASSWORD=<12+ characters>
SEED_APPROVER_PASSWORD=<12+ characters>
```

Then, from the repository root:

```
npm run seed -- --confirm
```

Keep the admin password private. Only the officer, officer2 and approver credentials may be
published (D-06).
