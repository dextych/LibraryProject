import db from '#db';

export default (where, options = {}) => db.RefreshSession.findOne({ where, ...options });
