'use strict';
const { z, uuid, optionalText, isoDate, optionalPhone, phone } = require('./common');
module.exports = {
  appointment: z.object({ listingId: uuid, startsAt: isoDate, optionIds: z.array(uuid).max(20).default([]), note: optionalText(1000) }).strict(),
  serviceRequest: z.object({
    listingId: uuid, collectionLocation: z.string().trim().min(3, 'Enter the collection location').max(300),
    items: z.array(z.object({ optionId: uuid, quantity: z.coerce.number().int().min(1).max(500).default(1) })).max(30).default([]),
    details: z.record(z.string().max(500)).default({}).refine((o) => Object.keys(o).length <= 20, 'Too many detail fields'),
    note: optionalText(1000),
  }).strict(),
  order: z.object({
    listingId: uuid, items: z.array(z.object({ variantId: uuid.optional(), quantity: z.coerce.number().int().min(1).max(100).default(1) })).min(1, 'Add at least one item').max(20),
    fulfilmentMethod: z.enum(['PICKUP', 'DELIVERY']), deliveryLocation: optionalText(300), contactPhone: optionalPhone, note: optionalText(1000),
  }).strict(),
  action: z.object({ action: z.enum(['ACCEPT', 'DECLINE', 'CANCEL', 'COMPLETE', 'PROPOSE_TIME', 'ACCEPT_PROPOSAL', 'DECLINE_PROPOSAL', 'CONFIRM', 'MARK_READY', 'DISPATCH']), note: optionalText(500), proposedStartsAt: isoDate.optional() }).strict(),
  listQuery: z.object({
    type: z.enum(['APPOINTMENT', 'SERVICE_REQUEST', 'PRODUCT_ORDER']).optional(),
    status: z.string().max(40).optional(), group: z.enum(['active', 'past']).optional(),
    page: z.coerce.number().int().min(1).optional(), pageSize: z.coerce.number().int().min(1).max(50).optional(),
  }),
};
