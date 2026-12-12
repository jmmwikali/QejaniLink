-- 002: businesses, membership, universities served, opening hours, time off

CREATE TABLE businesses (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                      text NOT NULL,
  slug                      text NOT NULL UNIQUE,
  description               text NOT NULL DEFAULT '',
  category_id               uuid NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  subcategory_id            uuid REFERENCES subcategories(id) ON DELETE SET NULL,
  location_text             text NOT NULL DEFAULT '',
  phone                     text,
  whatsapp                  text,
  profile_image_url         text,
  cover_image_url           text,
  verification_status       text NOT NULL DEFAULT 'UNVERIFIED'
                              CHECK (verification_status IN ('UNVERIFIED','PENDING','VERIFIED','REJECTED','SUSPENDED')),
  verification_note         text,
  status_before_suspension  text,
  is_featured               boolean NOT NULL DEFAULT false,
  rating_avg                numeric(3,2) NOT NULL DEFAULT 0,
  rating_count              integer NOT NULL DEFAULT 0,
  created_by                uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  deleted_at                timestamptz            -- soft delete keeps historical interactions intact
);
CREATE INDEX businesses_category_idx ON businesses (category_id) WHERE deleted_at IS NULL;
CREATE INDEX businesses_verification_idx ON businesses (verification_status);
CREATE INDEX businesses_created_idx ON businesses (created_at DESC);
CREATE INDEX businesses_name_idx ON businesses (lower(name));

CREATE TABLE business_members (
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_role  text NOT NULL DEFAULT 'OWNER' CHECK (member_role IN ('OWNER','MANAGER')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id, user_id)
);
CREATE INDEX business_members_user_idx ON business_members (user_id);

CREATE TABLE business_universities (
  business_id    uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  university_id  uuid NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
  PRIMARY KEY (business_id, university_id)
);
CREATE INDEX business_universities_uni_idx ON business_universities (university_id);

-- Weekly operating hours (weekday 0 = Sunday ... 6 = Saturday), expressed in East Africa Time.
CREATE TABLE business_hours (
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  weekday      smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  is_closed    boolean NOT NULL DEFAULT false,
  opens_at     time,
  closes_at    time,
  break_start  time,
  break_end    time,
  PRIMARY KEY (business_id, weekday),
  CHECK (is_closed OR (opens_at IS NOT NULL AND closes_at IS NOT NULL AND closes_at > opens_at)),
  CHECK ((break_start IS NULL AND break_end IS NULL) OR (break_start IS NOT NULL AND break_end IS NOT NULL AND break_end > break_start))
);

CREATE TABLE business_time_off (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  off_date     date NOT NULL,
  reason       text,
  UNIQUE (business_id, off_date)
);
