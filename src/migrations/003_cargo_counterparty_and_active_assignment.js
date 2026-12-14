import { randomUUID } from 'node:crypto';

const cloneCargo = async (sequelize, transaction, sourceGuid, counterpartyGuid = null) => {
    const guid = randomUUID();
    await sequelize.query(`
        INSERT INTO cargo (
            id, name, cargo_type, weight_kg, volume_m3, declared_value,
            special_requirements, is_archived, created_at, updated_at, counterparty_id
        )
        SELECT :guid, name, cargo_type, weight_kg, volume_m3, declared_value,
            special_requirements, is_archived, NOW(), NOW(), :counterpartyGuid
        FROM cargo WHERE id = :sourceGuid
    `, { replacements: { guid, sourceGuid, counterpartyGuid }, transaction });
    return guid;
};

export async function up({ sequelize, transaction }) {
    await sequelize.query(`
        ALTER TABLE cargo ADD COLUMN IF NOT EXISTS counterparty_id UUID NULL
            REFERENCES counterparties(id) ON DELETE RESTRICT
    `, { transaction });

    // Preserve the customer already recorded on each historical trip. If a legacy
    // cargo was used for several customers, split it into one record per customer.
    const [cargoRows] = await sequelize.query('SELECT id FROM cargo ORDER BY id', { transaction });
    for (const cargo of cargoRows) {
        const [assignments] = await sequelize.query(`
            SELECT t.counterparty_id, MIN(t.planned_start_at) AS first_trip
            FROM trips t WHERE t.cargo_id = :cargoGuid
            GROUP BY t.counterparty_id
            ORDER BY first_trip ASC, t.counterparty_id ASC
        `, { replacements: { cargoGuid: cargo.id }, transaction });
        if (!assignments.length) continue;

        await sequelize.query('UPDATE cargo SET counterparty_id = :counterpartyGuid WHERE id = :cargoGuid', {
            replacements: { cargoGuid: cargo.id, counterpartyGuid: assignments[0].counterparty_id }, transaction
        });
        for (const assignment of assignments.slice(1)) {
            const cloneGuid = await cloneCargo(sequelize, transaction, cargo.id, assignment.counterparty_id);
            await sequelize.query('UPDATE trips SET cargo_id = :cloneGuid WHERE cargo_id = :cargoGuid AND counterparty_id = :counterpartyGuid', {
                replacements: { cloneGuid, cargoGuid: cargo.id, counterpartyGuid: assignment.counterparty_id }, transaction
            });
        }
    }

    // Active cargo must have exactly one planned or in-progress trip. Split any
    // legacy duplicates into equivalent cargo records before adding the constraint.
    const [duplicateGroups] = await sequelize.query(`
        SELECT cargo_id FROM trips
        WHERE status IN ('planned', 'in_progress')
        GROUP BY cargo_id HAVING COUNT(*) > 1
    `, { transaction });
    for (const group of duplicateGroups) {
        const [trips] = await sequelize.query(`
            SELECT id, counterparty_id FROM trips
            WHERE cargo_id = :cargoGuid AND status IN ('planned', 'in_progress')
            ORDER BY planned_start_at ASC, id ASC
        `, { replacements: { cargoGuid: group.cargo_id }, transaction });
        for (const trip of trips.slice(1)) {
            const cloneGuid = await cloneCargo(sequelize, transaction, group.cargo_id, trip.counterparty_id);
            await sequelize.query('UPDATE trips SET cargo_id = :cloneGuid WHERE id = :tripGuid', {
                replacements: { cloneGuid, tripGuid: trip.id }, transaction
            });
        }
    }

    await sequelize.query(`
        CREATE INDEX IF NOT EXISTS cargo_counterparty_idx ON cargo(counterparty_id);
        CREATE UNIQUE INDEX IF NOT EXISTS trips_active_cargo_unique
            ON trips(cargo_id) WHERE status IN ('planned', 'in_progress')
    `, { transaction });
}
