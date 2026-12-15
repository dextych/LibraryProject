import { DataTypes as SequelizeDataTypes } from 'sequelize';

export default (sequelize, DataTypes = SequelizeDataTypes) => {
    const TripExpense = sequelize.define('TripExpense', {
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
        createdByGuid: {
            type: DataTypes.UUID,
            field: 'created_by_id',
            allowNull: false
        },
        category: {
            type: DataTypes.STRING(40),
            allowNull: false
        },
        amount: {
            type: DataTypes.DECIMAL(12, 2),
            allowNull: false
        },
        spentAt: {
            type: DataTypes.DATE,
            field: 'spent_at',
            allowNull: false
        },
        comment: {
            type: DataTypes.STRING(500),
            allowNull: true
        }
    }, {
        tableName: 'trip_expenses',
        timestamps: true,
        underscored: true
    });

    TripExpense.associate = (models) => {
        TripExpense.belongsTo(models.Trip, {
            foreignKey: 'tripGuid',
            as: 'trip'
        });

        TripExpense.belongsTo(models.User, {
            foreignKey: 'createdByGuid',
            as: 'createdBy'
        });
    };

    return TripExpense;
};
