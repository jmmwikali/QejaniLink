-- 006: promotions foundation, homepage announcements, admin audit log

CREATE TABLE promotion_settings (
  placement       text PRIMARY KEY CHECK (placement IN ('HOME_FEATURED_BUSINESS','HOME_PROMOTED_LISTING','CATEGORY_TOP','SEARCH_BOOST')),
  label           text NOT NULL DEFAULT 'Promoted',
  is_enabled      boolean NOT NULL DEFAULT false,      -- off until the business model is finalised
  price_per_day   numeric(12,2) NOT NULL DEFAULT 0 CHECK (price_per_day >= 0),
  max_active      integer NOT NULL DEFAULT 3 CHECK (max_active >= 0),
  min_days        integer NOT NULL DEFAULT 1 CHECK (min_days >= 1),
  max_days        integer NOT NULL DEFAULT 30 CHECK (max_days >= 1),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
INSERT INTO promotion_settings (placement, label) VALUES
  ('HOME_FEATURED_BUSINESS','Promoted'),('HOME_PROMOTED_LISTING','Promoted'),
  ('CATEGORY_TOP','Promoted'),('SEARCH_BOOST','Promoted');

CREATE TABLE promotions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id   uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  listing_id    uuid REFERENCES listings(id) ON DELETE CASCADE,
  placement     text NOT NULL REFERENCES promotion_settings(placement),
  starts_at     timestamptz NOT NULL,
  ends_at       timestamptz NOT NULL,
  status        text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PAUSED','ENDED')),
  price_kes     numeric(12,2) NOT NULL DEFAULT 0,       -- recorded for bookkeeping only; no payment processing
  note          text,
  created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
CREATE INDEX promotions_active_idx ON promotions (placement, status, starts_at, ends_at);

CREATE TABLE promotion_events (
  id            bigserial PRIMARY KEY,
  promotion_id  uuid NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
  event_type    text NOT NULL CHECK (event_type IN ('IMPRESSION','CLICK')),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX promotion_events_promo_idx ON promotion_events (promotion_id, event_type);

CREATE TABLE announcements (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title       text NOT NULL,
  body        text NOT NULL DEFAULT '',
  link        text,
  is_active   boolean NOT NULL DEFAULT true,
  starts_at   timestamptz,
  ends_at     timestamptz,
  sort_order  integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE admin_audit_logs (
  id           bigserial PRIMARY KEY,
  admin_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  action       text NOT NULL,
  target_type  text,
  target_id    text,
  details      jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address   text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_created_idx ON admin_audit_logs (created_at DESC);
CREATE INDEX admin_audit_admin_idx ON admin_audit_logs (admin_id, created_at DESC);
