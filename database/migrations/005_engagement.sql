-- 005: saved items, reviews, notifications, reports

CREATE TABLE saved_businesses (
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, business_id)
);
CREATE TABLE saved_listings (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id  uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);

CREATE TABLE reviews (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interaction_id  uuid NOT NULL UNIQUE REFERENCES interactions(id) ON DELETE RESTRICT,  -- one review per interaction
  customer_id     uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  business_id     uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  listing_id      uuid REFERENCES listings(id) ON DELETE SET NULL,
  rating          smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body            text NOT NULL DEFAULT '',
  status          text NOT NULL DEFAULT 'VISIBLE' CHECK (status IN ('VISIBLE','HIDDEN')),
  moderation_note text,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reviews_business_idx ON reviews (business_id, status, created_at DESC);

CREATE TABLE notifications (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type            text NOT NULL,
  title           text NOT NULL,
  body            text NOT NULL DEFAULT '',
  link            text,
  interaction_id  uuid REFERENCES interactions(id) ON DELETE CASCADE,
  read_at         timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);
CREATE INDEX notifications_unread_idx ON notifications (user_id) WHERE read_at IS NULL;

CREATE TABLE reports (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type     text NOT NULL CHECK (target_type IN ('BUSINESS','LISTING','REVIEW','INTERACTION','USER','OTHER')),
  target_id       uuid,
  interaction_id  uuid REFERENCES interactions(id) ON DELETE SET NULL,
  reason          text NOT NULL,
  details         text NOT NULL DEFAULT '',
  status          text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','INVESTIGATING','RESOLVED','DISMISSED')),
  resolution_note text,
  resolved_by     uuid REFERENCES users(id) ON DELETE SET NULL,
  resolved_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reports_status_idx ON reports (status, created_at DESC);
CREATE INDEX reports_target_idx ON reports (target_type, target_id);
