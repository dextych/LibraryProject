import { Sequelize } from 'sequelize';
import { config } from './config.js';

const databaseOptions = {
    dialect: 'postgres',
    logging: false,
    pool: { max: 10, min: 0, acquire: 30000, idle: 10000 },
    dialectOptions: config.db.ssl ? { ssl: { require: true, rejectUnauthorized: false } } : {}
};

const sequelize = config.db.url
    ? new Sequelize(config.db.url, databaseOptions)
    : new Sequelize(config.db.name, config.db.user, config.db.password, {
        ...databaseOptions,
        host: config.db.host,
        port: config.db.port
    });

export default sequelize;
