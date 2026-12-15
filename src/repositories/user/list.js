import { Op } from 'sequelize';
import db from '#db';

export default ({ page, limit, search = '' }) => {
    const where = search
        ? {
            [Op.or]: [
                { name: { [Op.iLike]: `%${search}%` } },
                { email: { [Op.iLike]: `%${search}%` } }
            ]
        }
        : {};

    return db.User.findAndCountAll({
        where,
        attributes: { exclude: ['passwordHash'] },
        order: [['createdAt', 'DESC']],
        limit,
        offset: (page - 1) * limit
    });
};
