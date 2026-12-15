import { DataTypes as SequelizeDataTypes } from 'sequelize';

export default (sequelize, DataTypes = SequelizeDataTypes) => {
    const Driver = sequelize.define('Driver', {
        guid: {
            type: DataTypes.UUID,
            field: 'id',
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        userGuid: {
            type: DataTypes.UUID,
            field: 'user_id',
            allowNull: true,
            unique: true
        },
        fullName: {
            type: DataTypes.STRING(160),
            field: 'full_name',
            allowNull: false
        },
        licenseNumber: {
            type: DataTypes.STRING(40),
            field: 'license_number',
            allowNull: true
        },
        licenseCategories: {
            type: DataTypes.ARRAY(DataTypes.STRING),
            field: 'license_categories',
            allowNull: false,
            defaultValue: []
        },
        experienceYears: {
            type: DataTypes.INTEGER,
            field: 'experience_years',
            allowNull: true
        },
        phone: {
            type: DataTypes.STRING(30),
            allowNull: true
        },
        status: {
            type: DataTypes.STRING(20),
            allowNull: false,
            defaultValue: 'available',
            validate: {
                isIn: [['available', 'on_trip', 'vacation', 'sick']]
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
        tableName: 'drivers',
        timestamps: true,
        underscored: true
    });

    Driver.associate = (models) => {
        Driver.belongsTo(models.User, {
            foreignKey: 'userGuid',
            as: 'user'
        });

        Driver.hasMany(models.Trip, {
            foreignKey: 'driverGuid',
            as: 'trips'
        });
    };

    return Driver;
};
