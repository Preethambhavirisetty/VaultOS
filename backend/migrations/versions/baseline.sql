CREATE TABLE IF NOT EXISTS profiles (
    name text PRIMARY KEY,
    email text UNIQUE,
    password_hash text,
    invite_hash text UNIQUE,
    invite_until timestamptz,
    failed_attempts integer NOT NULL DEFAULT 0,
    retry_after timestamptz,
    CHECK (password_hash IS NULL OR (email IS NOT NULL AND invite_hash IS NULL))
);
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_name_check;
CREATE TABLE IF NOT EXISTS sessions (
    token_hash text PRIMARY KEY,
    profile text NOT NULL REFERENCES profiles(name),
    expires timestamptz NOT NULL
);

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS bank_items (
    id text PRIMARY KEY,
    profile text NOT NULL REFERENCES profiles(name),
    secret bytea NOT NULL,
    sync_cursor text,
    synced_at timestamptz,
    next_sync timestamptz NOT NULL DEFAULT now(),
    needs_login boolean NOT NULL DEFAULT false,
    issue text
);
CREATE TABLE IF NOT EXISTS bank_accounts (
    item text NOT NULL REFERENCES bank_items(id),
    id text NOT NULL,
    name text NOT NULL,
    balance numeric,
    currency text,
    PRIMARY KEY (item,id)
);
CREATE TABLE IF NOT EXISTS bank_transactions (
    item text NOT NULL REFERENCES bank_items(id),
    id text NOT NULL,
    account text NOT NULL,
    posted date NOT NULL,
    name text NOT NULL,
    amount numeric NOT NULL,
    currency text,
    pending boolean NOT NULL,
    PRIMARY KEY (item,id)
);

CREATE TABLE IF NOT EXISTS manual_accounts (
    profile text NOT NULL REFERENCES profiles(name),
    bank text NOT NULL,
    nickname text NOT NULL,
    kind text NOT NULL,
    balance numeric(16,2) NOT NULL,
    PRIMARY KEY(profile, bank, nickname, kind)
);

ALTER TABLE bank_accounts ADD COLUMN IF NOT EXISTS subtype text,
    ADD COLUMN IF NOT EXISTS available numeric, ADD COLUMN IF NOT EXISTS credit_limit numeric;
ALTER TABLE bank_transactions ADD COLUMN IF NOT EXISTS category text;
