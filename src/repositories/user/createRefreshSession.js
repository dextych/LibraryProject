import db from '#db';

export default (values, options) => db.RefreshSession.create(values, options);
