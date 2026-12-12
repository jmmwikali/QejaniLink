'use strict';
const { z, uuid, trimmed, money, imageRef } = require('./common');
const option = z.object({ id: uuid.optional(), groupName: z.string().trim().max(60).default('Options'), name: trimmed(1, 80, 'Option name'), price: money.nullable().optional(), allowQuantity: z.boolean().default(false) });
const variant = z.object({ id: uuid.optional(), label: trimmed(1, 80, 'Variant label'), size: z.string().trim().max(30).nullable().optional(), colour: z.string().trim().max(30).nullable().optional(), price: money.nullable().optional(), stock: z.coerce.number().int().min(0).max(100000).nullable().optional() });
const body = {
  businessId: uuid, title: trimmed(3, 100, 'Title'), description: z.string().trim().max(3000).default(''),
  categoryId: uuid, subcategoryId: uuid.nullable().optional(),
  listingType: z.enum(['SERVICE', 'PRODUCT']), interactionMethod: z.enum(['APPOINTMENT', 'SERVICE_REQUEST', 'PRODUCT_ORDER']),
  pricingType: z.enum(['FIXED', 'STARTING', 'RANGE', 'QUOTE']).default('FIXED'),
  priceMin: money.nullable().optional(), priceMax: money.nullable().optional(),
  locationText: z.string().trim().max(200).default(''),
  slotMinutes: z.coerce.number().int().min(15).max(480).nullable().optional(),
  fulfilmentMethods: z.array(z.enum(['PICKUP', 'DELIVERY'])).max(2).default([]),
  isActive: z.boolean().default(true),
  images: z.array(imageRef).max(6).default([]),
  serviceOptions: z.array(option).max(40).default([]),
  productVariants: z.array(variant).max(60).default([]),
};
module.exports = {
  create: z.object(body).strict(),
  update: z.object(body).omit({ businessId: true, listingType: true, interactionMethod: true }).partial().strict(),
  search: z.object({
    q: z.string().trim().max(100).optional(), universityId: uuid.optional(), categoryId: uuid.optional(), subcategoryId: uuid.optional(), businessId: uuid.optional(),
    type: z.enum(['SERVICE', 'PRODUCT']).optional(), method: z.enum(['APPOINTMENT', 'SERVICE_REQUEST', 'PRODUCT_ORDER']).optional(),
    minPrice: money.optional(), maxPrice: money.optional(), minRating: z.coerce.number().min(0).max(5).optional(),
    sort: z.enum(['relevance', 'newest', 'price_asc', 'price_desc', 'rating']).optional(),
    kind: z.enum(['all', 'listings', 'businesses']).optional(),
    page: z.coerce.number().int().min(1).optional(), pageSize: z.coerce.number().int().min(1).max(50).optional(),
  }),
};