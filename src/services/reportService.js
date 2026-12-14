import { Op } from 'sequelize';
import db from '#db';
import { AppError } from '../infrastructure/errors/appError.js';

const dateRange = query => {
    const now = new Date();
    const startDefault = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const endDefault = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const from = query.from ? new Date(query.from) : startDefault;
    const to = query.to ? new Date(query.to) : new Date(endDefault.getTime() - 1);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) throw new AppError('Укажите корректный период отчёта', 'VALID_ERR', 400);
    if (to - from > 366 * 24 * 60 * 60 * 1000) throw new AppError('Период отчёта не может превышать один год', 'VALID_ERR', 400);
    return { from, to };
};

const loadRows = async query => {
    const { from, to } = dateRange(query);
    const where = { plannedStartAt: { [Op.gte]: from, [Op.lte]: to } };
    if (query.status) {
        if (!['planned', 'in_progress', 'completed', 'cancelled'].includes(query.status)) throw new AppError('Неизвестный статус рейса', 'VALID_ERR', 400);
        where.status = query.status;
    }
    const trips = await db.Trip.findAll({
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
    return trips.map(trip => {
        const row = trip.toJSON();
        const expenseCents = (row.expenses || []).reduce((total, item) => total + Math.round(Number(item.amount) * 100), 0);
        return { ...row, expenseTotal: expenseCents / 100, profit: Number(row.revenue || 0) - expenseCents / 100 };
    });
};

const summary = rows => ({
    totalTrips: rows.length,
    plannedTrips: rows.filter(item => item.status === 'planned').length,
    activeTrips: rows.filter(item => item.status === 'in_progress').length,
    completedTrips: rows.filter(item => item.status === 'completed').length,
    totalRevenue: rows.reduce((sum, item) => sum + Math.round(Number(item.revenue || 0) * 100), 0) / 100,
    totalExpenses: rows.reduce((sum, item) => sum + Math.round(item.expenseTotal * 100), 0) / 100,
    actualDistanceKm: rows.reduce((sum, item) => sum + Number(item.actualDistanceKm || 0), 0),
    profit: rows.reduce((sum, item) => sum + Math.round(item.profit * 100), 0) / 100
});

export const reportService = {
    async dashboard(query) {
        const rows = await loadRows(query);
        return { period: dateRange(query), summary: summary(rows) };
    },
    async trips(query) {
        const rows = await loadRows(query);
        return { period: dateRange(query), summary: summary(rows), items: rows };
    }
};
