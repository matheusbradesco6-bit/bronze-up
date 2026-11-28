# Safe rollout for clinic-finance migrations

The finance migrations are not applied by this project automatically. This includes the catalog/history, annual/seasonal-goals, monthly-goals, and protocol-profitability migrations. Apply them in dependency order. In particular, `202611130002_protocol_profitability.sql` depends on the base finance schema and `202611070001_clinic_finance_catalog_history.sql`. Do not apply them to a live database until its owner has created and verified a restorable backup and approved the production change.

## Before applying

1. Use the database owner's approved, private connection method. Do not paste a database URL, password, or token into chat or source control.
2. Create a full `public` schema archive in a protected local backup directory:

   ```sh
   pg_dump --format=custom --schema=public --file=bronzeup-before-finance.dump "$DATABASE_URL"
   ```

3. Verify that the archive can be read:

   ```sh
   pg_restore --list bronzeup-before-finance.dump
   ```

4. Record baseline row counts for `public.clinic_transactions` and `public.protocols`. Confirm that the archive contains both tables and retain it according to the clinic's backup policy.
5. Review the SQL files in `supabase/migrations/` and apply them only through the team's approved deployment process, in dependency order.

## After applying

Recheck the `clinic_transactions` and `protocols` row counts and verify representative historical transaction values against the baseline. Confirm that existing transactions still load before enabling catalog items or entering new versioned prices. For protocol profitability, verify that the recipe tables exist and that a test sale records a `profitability_snapshot` before relying on contribution reports.

The archive command and checks above are instructions only; this project session has not connected to, backed up, or modified any database.
