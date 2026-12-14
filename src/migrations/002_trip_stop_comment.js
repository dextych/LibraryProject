export async function up({ sequelize, transaction }) {
    await sequelize.query('ALTER TABLE trip_stops ADD COLUMN IF NOT EXISTS comment VARCHAR(500) NULL', { transaction });
}
