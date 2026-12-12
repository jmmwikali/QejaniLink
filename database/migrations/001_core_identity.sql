-- 001: universities, users, categories, password reset tokens
-- All timestamps are timestamptz and stored in UTC. Display conversion to East Africa Time happens in the UI.

CREATE TABLE universities (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  slug        text NOT NULL UNIQUE,
  short_name  text,
  city        text,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email             text NOT NULL,
  password_hash     text NOT NULL,
  full_name         text NOT NULL,
  phone             text,
  avatar_url        text,
  university_id     uuid REFERENCES universities(id) ON DELETE SET NULL,
  role              text NOT NULL DEFAULT 'CUSTOMER' CHECK (role IN ('CUSTOMER','BUSINESS_OWNER','ADMIN')),
  -- Admin permission keys, or '*' for a super admin. Only meaningful when role = 'ADMIN'.
  admin_permissions text[] NOT NULL DEFAULT '{}',
  status            text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED')),
  -- Incremented to revoke every session issued earlier (password reset, suspension, "log out everywhere").
  token_version     integer NOT NULL DEFAULT 0,
  last_login_at     timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_lower_uq ON users (lower(email));
CREATE INDEX users_role_idx ON users (role);
CREATE INDEX users_name_idx ON users (lower(full_name));

CREATE TABLE password_reset_tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,        -- sha256 of the emailed token; the raw token is never stored
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX password_reset_user_idx ON password_reset_tokens (user_id);

CREATE TABLE categories (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  slug         text NOT NULL UNIQUE,
  description  text,
  kind         text NOT NULL DEFAULT 'BOTH' CHECK (kind IN ('SERVICE','PRODUCT','BOTH')),
  sort_order   integer NOT NULL DEFAULT 0,
  is_active    boolean NOT NULL DEFAULT true,
  is_featured  boolean NOT NULL DEFAULT false,   -- shown in homepage category discovery
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE subcategories (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id  uuid NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  name         text NOT NULL,
  slug         text NOT NULL,
  sort_order   integer NOT NULL DEFAULT 0,
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (category_id, slug)
);
CREATE INDEX subcategories_category_idx ON subcategories (category_id, sort_order);
