import db from '#db';

export default callback => db.sequelize.transaction(callback);
