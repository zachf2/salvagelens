-- New enum values must be committed before later statements can use them.
-- The hosted SQL API runs each file as one transaction, so this stays separate
-- from 20261127200000_inventory_claim_approve.sql.

alter type public.device_status add value if not exists 'UNLISTED';
alter type public.claim_status add value if not exists 'PENDING_APPROVAL';
