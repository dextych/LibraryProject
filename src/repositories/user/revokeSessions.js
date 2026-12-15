import db from '#db';

export default (userGuid, transaction, revokedAt = new Date()) => db.RefreshSession.update(
    { revokedAt },
    { where: { userGuid, revokedAt: null }, transaction }
);
