import db from '#db';

export default options => db.User.count({
    where: { role: 'admin', isActive: true },
    ...options
});
