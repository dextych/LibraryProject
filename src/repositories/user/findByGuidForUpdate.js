import db from '#db';

export default (guid, transaction) => db.User.findByPk(guid, {
    transaction,
    lock: transaction.LOCK.UPDATE
});
