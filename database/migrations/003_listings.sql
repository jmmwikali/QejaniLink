-- 003: listings, images, service options, product variants

CREATE TABLE listings (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id         uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  title               text NOT NULL,
  description         text NOT NULL DEFAULT '',
  category_id         uuid NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  subcategory_id      uuid REFERENCES subcategories(id) ON DELETE SET NULL,
  listing_type        text NOT NULL CHECK (listing_type IN ('SERVICE','PRODUCT')),
  interaction_method  text NOT NULL CHECK (interaction_method IN ('APPOINTMENT','SERVICE_REQUEST','PRODUCT_ORDER')),
  pricing_type        text NOT NULL DEFAULT 'FIXED' CHECK (pricing_type IN ('FIXED','STARTING','RANGE','QUOTE')),
  price_min           numeric(12,2) CHECK (price_min IS NULL OR price_min >= 0),
  price_max           numeric(12,2) CHECK (price_max IS NULL OR price_max >= 0),
  currency            text NOT NULL DEFAULT 'KES',
  location_text       text NOT NULL DEFAULT '',
  slot_minutes        integer CHECK (slot_minutes IS NULL OR slot_minutes BETWEEN 15 AND 480),
  fulfilment_methods  text[] NOT NULL DEFAULT '{}',          -- subset of PICKUP, DELIVERY (products)
  is_active           boolean NOT NULL DEFAULT true,
  moderation_status   text NOT NULL DEFAULT 'APPROVED' CHECK (moderation_status IN ('APPROVED','REMOVED')),
  moderation_note     text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  deleted_at          timestamptz,
  CHECK ((listing_type = 'SERVICE' AND interaction_method IN ('APPOINTMENT','SERVICE_REQUEST'))
      OR (listing_type = 'PRODUCT' AND interaction_method = 'PRODUCT_ORDER')),
  CHECK (pricing_type = 'QUOTE' OR price_min IS NOT NULL),
  CHECK (pricing_type <> 'RANGE' OR (price_max IS NOT NULL AND price_max >= price_min)),
  CHECK (interaction_method <> 'APPOINTMENT' OR slot_minutes IS NOT NULL)
);
CREATE INDEX listings_business_idx ON listings (business_id) WHERE deleted_at IS NULL;
CREATE INDEX listings_category_idx ON listings (category_id, subcategory_id) WHERE deleted_at IS NULL;
CREATE INDEX listings_browse_idx ON listings (is_active, moderation_status, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX listings_title_idx ON listings (lower(title));

CREATE TABLE listing_images (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id  uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  url         text NOT NULL,
  sort_order  integer NOT NULL DEFAULT 0
);
CREATE INDEX listing_images_listing_idx ON listing_images (listing_id, sort_order);

-- Flexible choices for services (device type, design, laundry item...). Not laundry-specific.
CREATE TABLE service_options (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id      uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  group_name      text NOT NULL DEFAULT 'Options',
  name            text NOT NULL,
  price           numeric(12,2) CHECK (price IS NULL OR price >= 0),
  allow_quantity  boolean NOT NULL DEFAULT false,
  sort_order      integer NOT NULL DEFAULT 0
);
CREATE INDEX service_options_listing_idx ON service_options (listing_id, sort_order);

CREATE TABLE product_variants (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id  uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  label       text NOT NULL,
  size        text,
  colour      text,
  price       numeric(12,2) CHECK (price IS NULL OR price >= 0),   -- overrides listing price when set
  stock       integer CHECK (stock IS NULL OR stock >= 0),          -- NULL = stock not tracked
  sort_order  integer NOT NULL DEFAULT 0
);
CREATE INDEX product_variants_listing_idx ON product_variants (listing_id, sort_order);
