'use strict';
// Local development / traditional hosting entry point. On Vercel the app is served through api/index.js instead.
const config = require('./config/env');
const app = require('./app');
app.listen(config.port, () => console.log(`QejaniLink API listening on http://localhost:${config.port}`));
