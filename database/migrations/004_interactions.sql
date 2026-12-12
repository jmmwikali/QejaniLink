-- 004: shared interaction engine (appointments, service requests, product orders)

CREATE TABLE interactions (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id      uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  business_id      uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  listing_id       uuid REFERENCES listings(id) ON DELETE SET NULL,
  listing_title    text NOT NULL,                 -- snapshot so history survives listing edits/removal
  type             text NOT NULL CHECK (type IN ('APPOINTMENT','SERVICE_REQUEST','PRODUCT_ORDER')),
  status           text NOT NULL DEFAULT 'PENDING_RESPONSE' CHECK (status IN (
                     'PENDING_RESPONSE','TIME_PROPOSED','ACCEPTED_ARRANGEMENTS_PENDING','CONFIRMED',
                     'ACCEPTED','READY_FOR_PICKUP','DISPATCHED','COMPLETED','DECLINED','CANCELLED')),
  customer_note    text,
  estimated_total  numeric(12,2),
  completed_at     timestamptz,
  last_reminded_at timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX interactions_customer_idx ON interactions (customer_id, type, created_at DESC);
CREATE INDEX interactions_business_idx ON interactions (business_id, type, status, created_at DESC);
CREATE INDEX interactions_status_idx ON interactions (status, updated_at);

CREATE TABLE appointment_details (
  interaction_id        uuid PRIMARY KEY REFERENCES interactions(id) ON DELETE CASCADE,
  business_id           uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  requested_starts_at   timestamptz NOT NULL,
  starts_at             timestamptz NOT NULL,      -- current slot: the request, or the provider's proposed time
  ends_at               timestamptz NOT NULL,
  slot_active           boolean NOT NULL DEFAULT true,
  CHECK (ends_at > starts_at)
);
-- Database-level double-booking protection: one active booking per business per slot start.
CREATE UNIQUE INDEX appointment_slot_uq ON appointment_details (business_id, starts_at) WHERE slot_active;

CREATE TABLE service_request_details (
  interaction_id       uuid PRIMARY KEY REFERENCES interactions(id) ON DELETE CASCADE,
  collection_location  text NOT NULL,
  details              jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE product_orders (
  interaction_id    uuid PRIMARY KEY REFERENCES interactions(id) ON DELETE CASCADE,
  fulfilment_method text NOT NULL CHECK (fulfilment_method IN ('PICKUP','DELIVERY')),
  delivery_location text,
  contact_phone     text
);

CREATE TABLE interaction_items (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interaction_id     uuid NOT NULL REFERENCES interactions(id) ON DELETE CASCADE,
  service_option_id  uuid REFERENCES service_options(id) ON DELETE SET NULL,
  product_variant_id uuid REFERENCES product_variants(id) ON DELETE SET NULL,
  label              text NOT NULL,
  quantity           integer NOT NULL DEFAULT 1 CHECK (quantity > 0 AND quantity <= 1000),
  unit_price         numeric(12,2),
  stock_reserved     boolean NOT NULL DEFAULT false
);
CREATE INDEX interaction_items_interaction_idx ON interaction_items (interaction_id);

CREATE TABLE interaction_events (
  id             bigserial PRIMARY KEY,
  interaction_id uuid NOT NULL REFERENCES interactions(id) ON DELETE CASCADE,
  actor_id       uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_side     text NOT NULL CHECK (actor_side IN ('CUSTOMER','PROVIDER','SYSTEM')),
  event_type     text NOT NULL,
  from_status    text,
  to_status      text,
  note           text,
  metadata       jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX interaction_events_interaction_idx ON interaction_events (interaction_id, id);
