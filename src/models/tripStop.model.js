import { DataTypes as SequelizeDataTypes } from 'sequelize';

export default (sequelize, DataTypes = SequelizeDataTypes) => {
    const TripStop = sequelize.define('TripStop', {
        guid: {
            type: DataTypes.UUID,
            field: 'id',
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        tripGuid: {
            type: DataTypes.UUID,
            field: 'trip_id',
            allowNull: false
        },
        orderIndex: {
            type: DataTypes.INTEGER,
            field: 'order_index',
            allowNull: false
        },
        stopType: {
            type: DataTypes.STRING(20),
            field: 'stop_type',
            allowNull: false,
            defaultValue: 'waypoint',
            validate: {
                isIn: [['origin', 'destination', 'waypoint', 'rest']]
            }
        },
        name: {
            type: DataTypes.STRING(180),
            allowNull: true
        },
        address: {
            type: DataTypes.STRING(300),
            allowNull: false
        },
        comment: {
            type: DataTypes.STRING(500),
            allowNull: true
        },
        latitude: {
            type: DataTypes.DECIMAL(9, 6),
            allowNull: true
        },
        longitude: {
            type: DataTypes.DECIMAL(9, 6),
            allowNull: true
        },
        providerPlaceId: {
            type: DataTypes.STRING(180),
            field: 'provider_place_id',
            allowNull: true
        },
        isSuggested: {
            type: DataTypes.BOOLEAN,
            field: 'is_suggested',
            allowNull: false,
            defaultValue: false
        },
        isConfirmed: {
            type: DataTypes.BOOLEAN,
            field: 'is_confirmed',
            allowNull: false,
            defaultValue: true
        },
        plannedArrivalAt: {
            type: DataTypes.DATE,
            field: 'planned_arrival_at',
            allowNull: true
        },
        actualArrivalAt: {
            type: DataTypes.DATE,
            field: 'actual_arrival_at',
            allowNull: true
        }
    }, {
        tableName: 'trip_stops',
        timestamps: true,
        underscored: true
    });

    TripStop.associate = (models) => {
        TripStop.belongsTo(models.Trip, {
            foreignKey: 'tripGuid',
            as: 'trip'
        });
    };

    return TripStop;
};
