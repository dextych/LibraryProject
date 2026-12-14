import db from '#db';

export default async (email, options = {}) => db.User.findOne({
    where: { email: email.trim().toLowerCase() },
    ...options
});
