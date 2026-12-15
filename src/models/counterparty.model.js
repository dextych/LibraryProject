import { DataTypes as SequelizeDataTypes } from 'sequelize';

export default (sequelize, DataTypes = SequelizeDataTypes) => {
    const Counterparty = sequelize.define('Counterparty', {
        guid: {
            type: DataTypes.UUID,
            field: 'id',
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        kind: {
            type: DataTypes.STRING(20),
            allowNull: false,
            defaultValue: 'company',
            validate: {
                isIn: [['company', 'person']]
            }
        },
        name: {
            type: DataTypes.STRING(180),
            allowNull: false
        },
        taxId: {
            type: DataTypes.STRING(20),
            field: 'tax_id',
            allowNull: true
        },
        contactName: {
            type: DataTypes.STRING(160),
            field: 'contact_name',
            allowNull: true
        },
        phone: {
            type: DataTypes.STRING(30),
            allowNull: true
        },
        email: {
            type: DataTypes.STRING(254),
            allowNull: true,
            validate: {
                isEmail: true
            }
        },
        address: {
            type: DataTypes.STRING(300),
            allowNull: true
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
        tableName: 'counterparties',
        timestamps: true,
        underscored: true
    });

    Counterparty.associate = (models) => {
        Counterparty.hasMany(models.Cargo, {
            foreignKey: 'counterpartyGuid',
            as: 'cargoes'
        });

        Counterparty.hasMany(models.Trip, {
            foreignKey: 'counterpartyGuid',
            as: 'trips'
        });
    };

    return Counterparty;
};
