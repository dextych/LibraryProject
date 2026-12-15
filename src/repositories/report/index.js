import { Op } from 'sequelize';
import db from '#db';

export const reportRepository = {
    listTrips({ from, to, status }) {
        const where = { plannedStartAt: { [Op.gte]: from, [Op.lte]: to } };
        if (status) where.status = status;

        return db.Trip.findAll({
            where,
            include: [
                { model: db.Counterparty, as: 'counterparty', attributes: ['name'] },
                { model: db.Cargo, as: 'cargo', attributes: ['name'] },
                { model: db.Vehicle, as: 'vehicle', attributes: ['plateNumber'] },
                { model: db.Driver, as: 'driver', attributes: ['fullName'] },
                { model: db.TripExpense, as: 'expenses', attributes: ['amount'] }
            ],
            order: [['plannedStartAt', 'DESC']],
            limit: 5000
        });
    }
};
