import { Sequelize } from 'sequelize';
import sequelize from '../../config/sequelize.js';
import initializeUser from './user.model.js';
import initializeRefreshSession from './refreshSession.model.js';
import initializeVehicle from './vehicle.model.js';
import initializeDriver from './driver.model.js';
import initializeCargo from './cargo.model.js';
import initializeCounterparty from './counterparty.model.js';
import initializeTrip from './trip.model.js';
import initializeTripStop from './tripStop.model.js';
import initializeTripEvent from './tripEvent.model.js';
import initializeTripExpense from './tripExpense.model.js';
import initializeTripAttachment from './tripAttachment.model.js';

const db = { sequelize, Sequelize };
const initializers = [
    initializeUser,
    initializeRefreshSession,
    initializeVehicle,
    initializeDriver,
    initializeCargo,
    initializeCounterparty,
    initializeTrip,
    initializeTripStop,
    initializeTripEvent,
    initializeTripExpense,
    initializeTripAttachment
];

for (const initialize of initializers) {
    const model = initialize(sequelize, Sequelize.DataTypes);
    db[model.name] = model;
}

db.User.hasMany(db.RefreshSession, { foreignKey: 'userGuid', as: 'refreshSessions' });
db.RefreshSession.belongsTo(db.User, { foreignKey: 'userGuid', as: 'user' });
db.User.hasOne(db.Driver, { foreignKey: 'userGuid', as: 'driverProfile' });
db.Driver.belongsTo(db.User, { foreignKey: 'userGuid', as: 'user' });

db.Trip.belongsTo(db.Counterparty, { foreignKey: 'counterpartyGuid', as: 'counterparty' });
db.Trip.belongsTo(db.Cargo, { foreignKey: 'cargoGuid', as: 'cargo' });
db.Cargo.belongsTo(db.Counterparty, { foreignKey: 'counterpartyGuid', as: 'counterparty' });
db.Counterparty.hasMany(db.Cargo, { foreignKey: 'counterpartyGuid', as: 'cargoes' });
db.Trip.belongsTo(db.Vehicle, { foreignKey: 'vehicleGuid', as: 'vehicle' });
db.Trip.belongsTo(db.Driver, { foreignKey: 'driverGuid', as: 'driver' });
db.Trip.belongsTo(db.User, { foreignKey: 'createdByGuid', as: 'createdBy' });
db.Trip.hasMany(db.TripStop, { foreignKey: 'tripGuid', as: 'stops' });
db.Trip.hasMany(db.TripEvent, { foreignKey: 'tripGuid', as: 'events' });
db.Trip.hasMany(db.TripExpense, { foreignKey: 'tripGuid', as: 'expenses' });
db.Trip.hasMany(db.TripAttachment, { foreignKey: 'tripGuid', as: 'attachments' });
db.TripStop.belongsTo(db.Trip, { foreignKey: 'tripGuid', as: 'trip' });
db.TripEvent.belongsTo(db.Trip, { foreignKey: 'tripGuid', as: 'trip' });
db.TripEvent.belongsTo(db.User, { foreignKey: 'actorGuid', as: 'actor' });
db.TripExpense.belongsTo(db.Trip, { foreignKey: 'tripGuid', as: 'trip' });
db.TripExpense.belongsTo(db.User, { foreignKey: 'createdByGuid', as: 'createdBy' });
db.TripAttachment.belongsTo(db.Trip, { foreignKey: 'tripGuid', as: 'trip' });
db.TripAttachment.belongsTo(db.User, { foreignKey: 'uploadedByGuid', as: 'uploadedBy' });

export { sequelize };
export default db;
