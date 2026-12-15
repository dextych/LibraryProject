import { DataTypes as SequelizeDataTypes } from 'sequelize';

export default (sequelize, DataTypes = SequelizeDataTypes) => {
    const TripEvent = sequelize.define('TripEvent', {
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
        actorGuid: {
            type: DataTypes.UUID,
            field: 'actor_id',
            allowNull: false
        },
        oldStatus: {
            type: DataTypes.STRING(20),
            field: 'old_status',
            allowNull: true
        },
        newStatus: {
            type: DataTypes.STRING(20),
            field: 'new_status',
            allowNull: false
        },
        eventType: {
            type: DataTypes.STRING(40),
            field: 'event_type',
            allowNull: false
        },
        comment: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        metadata: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: {}
        }
    }, {
        tableName: 'trip_events',
        timestamps: true,
        updatedAt: false,
        underscored: true
    });

    TripEvent.associate = (models) => {
        TripEvent.belongsTo(models.Trip, {
            foreignKey: 'tripGuid',
            as: 'trip'
        });

        TripEvent.belongsTo(models.User, {
            foreignKey: 'actorGuid',
            as: 'actor'
        });
    };

    return TripEvent;
};
