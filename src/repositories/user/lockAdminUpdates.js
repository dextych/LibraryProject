import db from '#db';

export default transaction => db.sequelize.query(
    'SELECT pg_advisory_xact_lock(187011220, 1)',
    { transaction }
);
