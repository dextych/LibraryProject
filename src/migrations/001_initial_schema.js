export async function up({ sequelize, transaction }) {
    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS users (
            id UUID PRIMARY KEY,
            name VARCHAR(120) NOT NULL,
            email VARCHAR(254) NOT NULL,
            role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'logist', 'driver')),
            password_hash VARCHAR(100) NOT NULL,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        DO $$
        DECLARE
            disabled_duplicate_accounts INTEGER := 0;
        BEGIN
            IF to_regclass('\"Users\"') IS NOT NULL THEN
                SELECT COALESCE(sum(email_count - 1), 0)::INTEGER
                INTO disabled_duplicate_accounts
                FROM (
                    SELECT count(*) AS email_count
                    FROM \"Users\"
                    GROUP BY lower(trim(email))
                    HAVING count(*) > 1
                ) AS duplicate_groups;

                EXECUTE $copy$
                    INSERT INTO users (id, name, email, role, password_hash, is_active, created_at, updated_at)
                    SELECT
                        guid,
                        name,
                        CASE WHEN duplicate_rank = 1 THEN normalized_email ELSE 'legacy+' || guid::text || '@invalid.local' END,
                        mapped_role,
                        password,
                        duplicate_rank = 1,
                        COALESCE(created_at, NOW()),
                        COALESCE(updated_at, NOW())
                    FROM (
                        SELECT
                            guid,
                            name,
                            lower(trim(email)) AS normalized_email,
                            CASE role::text WHEN 'user' THEN 'driver' WHEN 'admin' THEN 'admin' WHEN 'logist' THEN 'logist' ELSE 'driver' END AS mapped_role,
                            password,
                            \"createdAt\" AS created_at,
                            \"updatedAt\" AS updated_at,
                            row_number() OVER (
                                PARTITION BY lower(trim(email))
                                ORDER BY CASE role::text WHEN 'admin' THEN 0 WHEN 'logist' THEN 1 ELSE 2 END,
                                    \"createdAt\" ASC NULLS LAST,
                                    guid ASC
                            ) AS duplicate_rank
                        FROM \"Users\"
                    ) AS ranked_users
                    ON CONFLICT (id) DO NOTHING
                $copy$;

                IF disabled_duplicate_accounts > 0 THEN
                    RAISE NOTICE 'Migrated % duplicate legacy account(s) as inactive with recovery email addresses', disabled_duplicate_accounts;
                END IF;
            END IF;
        END $$;

        CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (lower(email));

        CREATE TABLE IF NOT EXISTS refresh_sessions (
            id UUID PRIMARY KEY,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash CHAR(64) NOT NULL UNIQUE,
            expires_at TIMESTAMPTZ NOT NULL,
            revoked_at TIMESTAMPTZ NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS refresh_sessions_user_idx ON refresh_sessions (user_id);

        CREATE TABLE IF NOT EXISTS vehicles (
            id UUID PRIMARY KEY,
            plate_number VARCHAR(20) NOT NULL,
            make VARCHAR(80) NULL,
            model VARCHAR(80) NULL,
            vehicle_type VARCHAR(60) NULL,
            capacity_kg NUMERIC(10,2) NOT NULL CHECK (capacity_kg >= 0),
            volume_m3 NUMERIC(10,2) NOT NULL CHECK (volume_m3 >= 0),
            length_m NUMERIC(10,2) NULL CHECK (length_m IS NULL OR length_m >= 0),
            width_m NUMERIC(10,2) NULL CHECK (width_m IS NULL OR width_m >= 0),
            height_m NUMERIC(10,2) NULL CHECK (height_m IS NULL OR height_m >= 0),
            status VARCHAR(20) NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'on_trip', 'repair')),
            notes TEXT NULL,
            is_archived BOOLEAN NOT NULL DEFAULT FALSE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE UNIQUE INDEX IF NOT EXISTS vehicles_plate_unique ON vehicles (lower(btrim(plate_number)));

        CREATE TABLE IF NOT EXISTS drivers (
            id UUID PRIMARY KEY,
            user_id UUID UNIQUE NULL REFERENCES users(id) ON DELETE SET NULL,
            full_name VARCHAR(160) NOT NULL,
            license_number VARCHAR(40) NULL,
            license_categories TEXT[] NOT NULL DEFAULT '{}',
            experience_years INTEGER NULL CHECK (experience_years IS NULL OR experience_years >= 0),
            phone VARCHAR(30) NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'on_trip', 'vacation', 'sick')),
            notes TEXT NULL,
            is_archived BOOLEAN NOT NULL DEFAULT FALSE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS counterparties (
            id UUID PRIMARY KEY,
            kind VARCHAR(20) NOT NULL DEFAULT 'company' CHECK (kind IN ('company', 'person')),
            name VARCHAR(180) NOT NULL,
            tax_id VARCHAR(20) NULL,
            contact_name VARCHAR(160) NULL,
            phone VARCHAR(30) NULL,
            email VARCHAR(254) NULL,
            address VARCHAR(300) NULL,
            notes TEXT NULL,
            is_archived BOOLEAN NOT NULL DEFAULT FALSE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS cargo (
            id UUID PRIMARY KEY,
            name VARCHAR(160) NOT NULL,
            cargo_type VARCHAR(80) NULL,
            weight_kg NUMERIC(10,2) NOT NULL CHECK (weight_kg >= 0),
            volume_m3 NUMERIC(10,2) NOT NULL CHECK (volume_m3 >= 0),
            declared_value NUMERIC(12,2) NULL CHECK (declared_value IS NULL OR declared_value >= 0),
            special_requirements TEXT NULL,
            is_archived BOOLEAN NOT NULL DEFAULT FALSE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS trips (
            id UUID PRIMARY KEY,
            trip_number VARCHAR(40) NOT NULL UNIQUE,
            counterparty_id UUID NOT NULL REFERENCES counterparties(id) ON DELETE RESTRICT,
            cargo_id UUID NOT NULL REFERENCES cargo(id) ON DELETE RESTRICT,
            vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
            driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE RESTRICT,
            created_by_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
            status VARCHAR(20) NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'in_progress', 'completed', 'cancelled')),
            planned_start_at TIMESTAMPTZ NOT NULL,
            planned_end_at TIMESTAMPTZ NOT NULL,
            actual_start_at TIMESTAMPTZ NULL,
            actual_end_at TIMESTAMPTZ NULL,
            origin_address VARCHAR(300) NOT NULL,
            origin_latitude NUMERIC(9,6) NULL CHECK (origin_latitude BETWEEN -90 AND 90),
            origin_longitude NUMERIC(9,6) NULL CHECK (origin_longitude BETWEEN -180 AND 180),
            destination_address VARCHAR(300) NOT NULL,
            destination_latitude NUMERIC(9,6) NULL CHECK (destination_latitude BETWEEN -90 AND 90),
            destination_longitude NUMERIC(9,6) NULL CHECK (destination_longitude BETWEEN -180 AND 180),
            planned_distance_km NUMERIC(10,2) NULL CHECK (planned_distance_km IS NULL OR planned_distance_km >= 0),
            planned_duration_minutes INTEGER NULL CHECK (planned_duration_minutes IS NULL OR planned_duration_minutes >= 0),
            route_geometry JSONB NULL,
            route_provider VARCHAR(40) NULL,
            route_calculated_at TIMESTAMPTZ NULL,
            revenue NUMERIC(12,2) NULL CHECK (revenue IS NULL OR revenue >= 0),
            planned_fuel_liters NUMERIC(10,2) NULL CHECK (planned_fuel_liters IS NULL OR planned_fuel_liters >= 0),
            actual_distance_km NUMERIC(10,2) NULL CHECK (actual_distance_km IS NULL OR actual_distance_km >= 0),
            actual_fuel_liters NUMERIC(10,2) NULL CHECK (actual_fuel_liters IS NULL OR actual_fuel_liters >= 0),
            notes TEXT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            CHECK (planned_end_at > planned_start_at)
        );
        CREATE INDEX IF NOT EXISTS trips_vehicle_interval_idx ON trips (vehicle_id, planned_start_at, planned_end_at) WHERE status IN ('planned', 'in_progress');
        CREATE INDEX IF NOT EXISTS trips_driver_interval_idx ON trips (driver_id, planned_start_at, planned_end_at) WHERE status IN ('planned', 'in_progress');
        CREATE INDEX IF NOT EXISTS trips_status_start_idx ON trips (status, planned_start_at);

        CREATE TABLE IF NOT EXISTS trip_stops (
            id UUID PRIMARY KEY,
            trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
            order_index INTEGER NOT NULL CHECK (order_index >= 0),
            stop_type VARCHAR(20) NOT NULL DEFAULT 'waypoint' CHECK (stop_type IN ('origin', 'destination', 'waypoint', 'rest')),
            name VARCHAR(180) NULL,
            address VARCHAR(300) NOT NULL,
            latitude NUMERIC(9,6) NULL CHECK (latitude BETWEEN -90 AND 90),
            longitude NUMERIC(9,6) NULL CHECK (longitude BETWEEN -180 AND 180),
            provider_place_id VARCHAR(180) NULL,
            is_suggested BOOLEAN NOT NULL DEFAULT FALSE,
            is_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
            planned_arrival_at TIMESTAMPTZ NULL,
            actual_arrival_at TIMESTAMPTZ NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE (trip_id, order_index)
        );

        CREATE TABLE IF NOT EXISTS trip_events (
            id UUID PRIMARY KEY,
            trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
            actor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
            old_status VARCHAR(20) NULL,
            new_status VARCHAR(20) NOT NULL,
            event_type VARCHAR(40) NOT NULL,
            comment TEXT NULL,
            metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS trip_events_trip_created_idx ON trip_events (trip_id, created_at);

        CREATE TABLE IF NOT EXISTS trip_expenses (
            id UUID PRIMARY KEY,
            trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
            created_by_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
            category VARCHAR(40) NOT NULL,
            amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
            spent_at TIMESTAMPTZ NOT NULL,
            comment VARCHAR(500) NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS trip_attachments (
            id UUID PRIMARY KEY,
            trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
            uploaded_by_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
            file_name VARCHAR(255) NOT NULL,
            storage_path VARCHAR(500) NOT NULL,
            mime_type VARCHAR(100) NOT NULL,
            file_size BIGINT NOT NULL CHECK (file_size > 0),
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
    `, { transaction });
}
