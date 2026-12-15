import { DataTypes as SequelizeDataTypes } from 'sequelize';

export default (sequelize, DataTypes = SequelizeDataTypes) => {
    const Cargo = sequelize.define('Cargo', {
        guid: {
            type: DataTypes.UUID,
            field: 'id',
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        counterpartyGuid: {
            type: DataTypes.UUID,
            field: 'counterparty_id',
            allowNull: true
        },
        name: {
            type: DataTypes.STRING(160),
            allowNull: false
        },
        cargoType: {
            type: DataTypes.STRING(80),
            field: 'cargo_type',
            allowNull: true
        },
        weightKg: {
            type: DataTypes.DECIMAL(10, 2),
            field: 'weight_kg',
            allowNull: false
        },
        volumeM3: {
            type: DataTypes.DECIMAL(10, 2),
            field: 'volume_m3',
            allowNull: false
        },
        declaredValue: {
            type: DataTypes.DECIMAL(12, 2),
            field: 'declared_value',
            allowNull: true
        },
        specialRequirements: {
            type: DataTypes.TEXT,
            field: 'special_requirements',
            allowNull: true
        },
        isArchived: {
            type: DataTypes.BOOLEAN,
            field: 'is_archived',
            allowNull: false,
            defaultValue: false
        }
    }, {
        tableName: 'cargo',
        timestamps: true,
        underscored: true
    });

    Cargo.associate = (models) => {
        Cargo.belongsTo(models.Counterparty, {
            foreignKey: 'counterpartyGuid',
            as: 'counterparty'
        });

        Cargo.hasMany(models.Trip, {
            foreignKey: 'cargoGuid',
            as: 'trips'
        });
    };

    return Cargo;
};
