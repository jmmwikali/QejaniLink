'use strict';
/** validate(schema, 'body'|'query'|'params') -> parsed data stored on req.valid[source] */
const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) return next(result.error);
  req.valid = req.valid || {};
  req.valid[source] = result.data;
  next();
};
module.exports = { validate };
