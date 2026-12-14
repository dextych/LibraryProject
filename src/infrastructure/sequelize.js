import db from '../models/index.js';

export default db;

export async function executeInTransaction(callback) {
    return db.sequelize.transaction(transaction => callback(transaction));
}
