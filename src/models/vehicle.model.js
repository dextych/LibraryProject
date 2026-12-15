import { DataTypes as SequelizeDataTypes } from 'sequelize';

export default (sequelize, DataTypes = SequelizeDataTypes) => {
    const Vehicle = sequelize.define('Vehicle', {
        guid: {
            type: DataTypes.UUID,
            field: 'id',
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        plateNumber: {
            type: DataTypes.STRING(20),
            field: 'plate_number',
            allowNull: false
        },
        make: {
            type: DataTypes.STRING(80),
            allowNull: true
        },
        model: {
            type: DataTypes.STRING(80),
            allowNull: true
        },
        vehicleType: {
            type: DataTypes.STRING(60),
            field: 'vehicle_type',
            allowNull: true
        },
        capacityKg: {
            type: DataTypes.DECIMAL(10, 2),
            field: 'capacity_kg',
            allowNull: false
        },
        volumeM3: {
            type: DataTypes.DECIMAL(10, 2),
            field: 'volume_m3',
            allowNull: false
        },
        lengthM: {
            type: DataTypes.DECIMAL(10, 2),
            field: 'length_m',
            allowNull: true
        },
        widthM: {
            type: DataTypes.DECIMAL(10, 2),
            field: 'width_m',
            allowNull: true
        },
        heightM: {
            type: DataTypes.DECIMAL(10, 2),
            field: 'height_m',
            allowNull: true
        },
        status: {
            type: DataTypes.STRING(20),
            allowNull: false,
            defaultValue: 'available',
            validate: {
                isIn: [['available', 'on_trip', 'repair']]
            }
        },
        notes: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        isArchived: {
            type: DataTypes.BOOLEAN,
            field: 'is_archived',
            allowNull: false,
            defaultValue: false
        }
    }, {
        tableName: 'vehicles',
        timestamps: true,
        underscored: true
    });

    Vehicle.associate = (models) => {
        Vehicle.hasMany(models.Trip, {
            foreignKey: 'vehicleGuid',
            as: 'trips'
        });
    };

    return Vehicle;
};
