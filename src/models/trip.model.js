import { DataTypes as SequelizeDataTypes } from 'sequelize';

export default (sequelize, DataTypes = SequelizeDataTypes) => {
    const Trip = sequelize.define('Trip', {
        guid: {
            type: DataTypes.UUID,
            field: 'id',
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        tripNumber: {
            type: DataTypes.STRING(40),
            field: 'trip_number',
            allowNull: false,
            unique: true
        },
        counterpartyGuid: {
            type: DataTypes.UUID,
            field: 'counterparty_id',
            allowNull: false
        },
        cargoGuid: {
            type: DataTypes.UUID,
            field: 'cargo_id',
            allowNull: false
        },
        vehicleGuid: {
            type: DataTypes.UUID,
            field: 'vehicle_id',
            allowNull: false
        },
        driverGuid: {
            type: DataTypes.UUID,
            field: 'driver_id',
            allowNull: false
        },
        createdByGuid: {
            type: DataTypes.UUID,
            field: 'created_by_id',
            allowNull: false
        },
        status: {
            type: DataTypes.STRING(20),
            allowNull: false,
            defaultValue: 'planned',
            validate: {
                isIn: [['planned', 'in_progress', 'completed', 'cancelled']]
            }
        },
        plannedStartAt: {
            type: DataTypes.DATE,
            field: 'planned_start_at',
            allowNull: false
        },
        plannedEndAt: {
            type: DataTypes.DATE,
            field: 'planned_end_at',
            allowNull: false
        },
        actualStartAt: {
            type: DataTypes.DATE,
            field: 'actual_start_at',
            allowNull: true
        },
        actualEndAt: {
            type: DataTypes.DATE,
            field: 'actual_end_at',
            allowNull: true
        },
        originAddress: {
            type: DataTypes.STRING(300),
            field: 'origin_address',
            allowNull: false
        },
        originLatitude: {
            type: DataTypes.DECIMAL(9, 6),
            field: 'origin_latitude',
            allowNull: true
        },
        originLongitude: {
            type: DataTypes.DECIMAL(9, 6),
            field: 'origin_longitude',
            allowNull: true
        },
        destinationAddress: {
            type: DataTypes.STRING(300),
            field: 'destination_address',
            allowNull: false
        },
        destinationLatitude: {
            type: DataTypes.DECIMAL(9, 6),
            field: 'destination_latitude',
            allowNull: true
        },
        destinationLongitude: {
            type: DataTypes.DECIMAL(9, 6),
            field: 'destination_longitude',
            allowNull: true
        },
        plannedDistanceKm: {
            type: DataTypes.DECIMAL(10, 2),
            field: 'planned_distance_km',
            allowNull: true
        },
        plannedDurationMinutes: {
            type: DataTypes.INTEGER,
            field: 'planned_duration_minutes',
            allowNull: true
        },
        routeGeometry: {
            type: DataTypes.JSONB,
            field: 'route_geometry',
            allowNull: true
        },
        routeProvider: {
            type: DataTypes.STRING(40),
            field: 'route_provider',
            allowNull: true
        },
        routeCalculatedAt: {
            type: DataTypes.DATE,
            field: 'route_calculated_at',
            allowNull: true
        },
        revenue: {
            type: DataTypes.DECIMAL(12, 2),
            allowNull: true
        },
        plannedFuelLiters: {
            type: DataTypes.DECIMAL(10, 2),
            field: 'planned_fuel_liters',
            allowNull: true
        },
        actualDistanceKm: {
            type: DataTypes.DECIMAL(10, 2),
            field: 'actual_distance_km',
            allowNull: true
        },
        actualFuelLiters: {
            type: DataTypes.DECIMAL(10, 2),
            field: 'actual_fuel_liters',
            allowNull: true
        },
        notes: {
            type: DataTypes.TEXT,
            allowNull: true
        }
    }, {
        tableName: 'trips',
        timestamps: true,
        underscored: true
    });

    Trip.associate = (models) => {
        Trip.belongsTo(models.Counterparty, {
            foreignKey: 'counterpartyGuid',
            as: 'counterparty'
        });

        Trip.belongsTo(models.Cargo, {
            foreignKey: 'cargoGuid',
            as: 'cargo'
        });

        Trip.belongsTo(models.Vehicle, {
            foreignKey: 'vehicleGuid',
            as: 'vehicle'
        });

        Trip.belongsTo(models.Driver, {
            foreignKey: 'driverGuid',
            as: 'driver'
        });

        Trip.belongsTo(models.User, {
            foreignKey: 'createdByGuid',
            as: 'createdBy'
        });

        Trip.hasMany(models.TripStop, {
            foreignKey: 'tripGuid',
            as: 'stops'
        });

        Trip.hasMany(models.TripEvent, {
            foreignKey: 'tripGuid',
            as: 'events'
        });

        Trip.hasMany(models.TripExpense, {
            foreignKey: 'tripGuid',
            as: 'expenses'
        });

        Trip.hasMany(models.TripAttachment, {
            foreignKey: 'tripGuid',
            as: 'attachments'
        });
    };

    return Trip;
};
