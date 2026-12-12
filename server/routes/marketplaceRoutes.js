'use strict';
const express = require('express');
const c = require('../controllers/marketplaceController');
const bv = require('../validators/business');
const lv = require('../validators/listing');
const { idParams, z } = require('../validators/common');
const { validate } = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

const r = express.Router();
// public catalogue / discovery
r.get('/universities', c.universities);
r.get('/categories', c.categories);
r.get('/home', c.home);
r.get('/search', validate(lv.search, 'query'), c.search);

// businesses
const bizRouter = express.Router();
bizRouter.get('/mine', requireAuth, c.myBusinesses);
bizRouter.post('/', requireAuth, validate(bv.create), c.createBusiness);
bizRouter.get('/:id/manage', requireAuth, validate(idParams, 'params'), c.getOwnedBusiness);
bizRouter.patch('/:id', requireAuth, validate(idParams, 'params'), validate(bv.update), c.updateBusiness);
bizRouter.put('/:id/hours', requireAuth, validate(idParams, 'params'), validate(bv.hours), c.setHours);
bizRouter.post('/:id/request-verification', requireAuth, validate(idParams, 'params'), c.requestVerification);
bizRouter.get('/:id/dashboard', requireAuth, validate(idParams, 'params'), c.dashboard);
bizRouter.get('/:id/listings', requireAuth, validate(idParams, 'params'), c.businessListings);
bizRouter.get('/:id/reviews', validate(idParams, 'params'), c.businessReviews);
bizRouter.get('/:idOrSlug', c.getBusiness);

// listings
const listRouter = express.Router();
listRouter.post('/', requireAuth, validate(lv.create), c.createListing);
listRouter.get('/:id/manage', requireAuth, validate(idParams, 'params'), c.getOwnedListing);
listRouter.get('/:id/slots', validate(idParams, 'params'), c.slots);
listRouter.get('/:id', validate(idParams, 'params'), c.getListing);
listRouter.patch('/:id', requireAuth, validate(idParams, 'params'), validate(lv.update), c.updateListing);
listRouter.delete('/:id', requireAuth, validate(idParams, 'params'), c.deleteListing);

// saved
const savedRouter = express.Router();
savedRouter.use(requireAuth);
savedRouter.get('/', c.savedList);
savedRouter.put('/businesses/:id', validate(idParams, 'params'), c.saveBusiness);
savedRouter.delete('/businesses/:id', validate(idParams, 'params'), c.unsaveBusiness);
savedRouter.put('/listings/:id', validate(idParams, 'params'), c.saveListing);
savedRouter.delete('/listings/:id', validate(idParams, 'params'), c.unsaveListing);

module.exports = { catalogRouter: r, bizRouter, listRouter, savedRouter };
