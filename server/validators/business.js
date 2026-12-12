'use strict';
const { z, uuid, trimmed, optionalText, optionalPhone, phone, imageRef } = require('./common');
const imageUrl = imageRef.nullable().optional();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)');
const base = {
  name: trimmed(2, 80, 'Business name'),
  description: z.string().trim().max(2000).default(''),
  categoryId: uuid, subcategoryId: uuid.nullable().optional(),
  universityIds: z.array(uuid).min(1, 'Choose at least one university').max(10),
  locationText: trimmed(2, 200, 'Location'),
  phone: optionalPhone, whatsapp: optionalPhone,
  profileImageUrl: imageUrl, coverImageUrl: imageUrl,
};
module.exports = {
  create: z.object(base).strict().refine((v) => v.phone || v.whatsapp, { message: 'Add a phone or WhatsApp number so customers can reach you', path: ['phone'] }),
  update: z.object(base).partial().strict(),
  hours: z.object({
    hours: z.array(z.object({
      weekday: z.number().int().min(0).max(6), isClosed: z.boolean().default(false),
      opensAt: time.nullable().optional(), closesAt: time.nullable().optional(),
      breakStart: time.nullable().optional(), breakEnd: time.nullable().optional(),
    })).max(7),
    timeOff: z.array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), reason: optionalText(120) })).max(120).default([]),
  }).strict(),
  list: z.object({ page: z.coerce.number().int().min(1).optional(), pageSize: z.coerce.number().int().min(1).max(50).optional() }),
  phone,
};