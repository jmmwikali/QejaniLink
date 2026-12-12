import { api } from './api';

export const authApi = {
  me: () => api.get('/auth/me'), register: (b) => api.post('/auth/register', b), login: (b) => api.post('/auth/login', b), logout: () => api.post('/auth/logout'),
  updateProfile: (b) => api.patch('/auth/me', b), changePassword: (b) => api.post('/auth/change-password', b), logoutAll: () => api.post('/auth/logout-all'),
  forgot: (b) => api.post('/auth/forgot-password', b), reset: (b) => api.post('/auth/reset-password', b),
};
export const catalogApi = { universities: () => api.get('/universities'), categories: () => api.get('/categories'), home: (q) => api.get('/home', q), search: (q) => api.get('/search', q) };
export const businessApi = {
  get: (idOrSlug) => api.get(`/businesses/${idOrSlug}`), mine: () => api.get('/businesses/mine'), create: (b) => api.post('/businesses', b), manage: (id) => api.get(`/businesses/${id}/manage`),
  update: (id, b) => api.patch(`/businesses/${id}`, b), setHours: (id, b) => api.put(`/businesses/${id}/hours`, b), requestVerification: (id) => api.post(`/businesses/${id}/request-verification`),
  dashboard: (id) => api.get(`/businesses/${id}/dashboard`), listings: (id) => api.get(`/businesses/${id}/listings`), reviews: (id, q) => api.get(`/businesses/${id}/reviews`, q),
};
export const listingApi = {
  get: (id) => api.get(`/listings/${id}`), manage: (id) => api.get(`/listings/${id}/manage`), create: (b) => api.post('/listings', b), update: (id, b) => api.patch(`/listings/${id}`, b),
  remove: (id) => api.del(`/listings/${id}`), slots: (id, date) => api.get(`/listings/${id}/slots`, { date }),
};
export const interactionApi = {
  appointment: (b) => api.post('/appointments', b), serviceRequest: (b) => api.post('/service-requests', b), order: (b) => api.post('/orders', b),
  mine: (q) => api.get('/interactions/mine', q), forBusiness: (id, q) => api.get(`/interactions/business/${id}`, q), get: (id) => api.get(`/interactions/${id}`),
  act: (id, b) => api.post(`/interactions/${id}/actions`, b),
};
export const savedApi = {
  list: () => api.get('/saved'), saveBusiness: (id) => api.put(`/saved/businesses/${id}`), unsaveBusiness: (id) => api.del(`/saved/businesses/${id}`),
  saveListing: (id) => api.put(`/saved/listings/${id}`), unsaveListing: (id) => api.del(`/saved/listings/${id}`),
};
export const reviewApi = { create: (b) => api.post('/reviews', b) };
export const reportApi = { create: (b) => api.post('/reports', b), mine: () => api.get('/reports/mine') };
export const notificationApi = { list: (q) => api.get('/notifications', q), unread: () => api.get('/notifications/unread-count'), read: (id) => api.post(`/notifications/${id}/read`), readAll: () => api.post('/notifications/read-all') };
export const promoApi = { click: (id) => api.post(`/promotions/${id}/events`, { type: 'CLICK' }) };
export const adminApi = {
  stats: () => api.get('/admin/stats'),
  users: (q) => api.get('/admin/users', q), user: (id) => api.get(`/admin/users/${id}`), setUserStatus: (id, b) => api.patch(`/admin/users/${id}/status`, b),
  businesses: (q) => api.get('/admin/businesses', q), decide: (id, b) => api.post(`/admin/businesses/${id}/decision`, b), feature: (id, featured) => api.patch(`/admin/businesses/${id}/featured`, { featured }),
  listings: (q) => api.get('/admin/listings', q), moderateListing: (id, b) => api.post(`/admin/listings/${id}/moderate`, b),
  categories: () => api.get('/admin/categories'), createCategory: (b) => api.post('/admin/categories', b), updateCategory: (id, b) => api.patch(`/admin/categories/${id}`, b),
  deleteCategory: (id) => api.del(`/admin/categories/${id}`), reorderCategories: (ids) => api.put('/admin/categories/reorder', { ids }),
  createSub: (catId, b) => api.post(`/admin/categories/${catId}/subcategories`, b), updateSub: (id, b) => api.patch(`/admin/subcategories/${id}`, b), deleteSub: (id) => api.del(`/admin/subcategories/${id}`),
  universities: () => api.get('/admin/universities'), createUniversity: (b) => api.post('/admin/universities', b), updateUniversity: (id, b) => api.patch(`/admin/universities/${id}`, b),
  reports: (q) => api.get('/admin/reports', q), resolveReport: (id, b) => api.post(`/admin/reports/${id}/resolve`, b),
  reviews: (q) => api.get('/admin/reviews', q), moderateReview: (id, b) => api.post(`/admin/reviews/${id}/moderate`, b),
  promoSettings: () => api.get('/admin/promotions/settings'), updatePromoSettings: (p, b) => api.patch(`/admin/promotions/settings/${p}`, b),
  promotions: () => api.get('/admin/promotions'), createPromotion: (b) => api.post('/admin/promotions', b), setPromotionStatus: (id, status) => api.patch(`/admin/promotions/${id}`, { status }),
  announcements: () => api.get('/admin/announcements'), createAnnouncement: (b) => api.post('/admin/announcements', b), updateAnnouncement: (id, b) => api.put(`/admin/announcements/${id}`, b), deleteAnnouncement: (id) => api.del(`/admin/announcements/${id}`),
  audit: (q) => api.get('/admin/audit-logs', q), stale: (q) => api.get('/admin/stale-interactions', q),
};
