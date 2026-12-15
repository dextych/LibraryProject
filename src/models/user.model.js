import { DataTypes as SequelizeDataTypes } from 'sequelize';

export default (sequelize, DataTypes = SequelizeDataTypes) => {
    const User = sequelize.define('User', {
        guid: {
            type: DataTypes.UUID,
            field: 'id',
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        name: {
            type: DataTypes.STRING(120),
            allowNull: false,
            validate: {
                len: [2, 120]
            }
        },
        email: {
            type: DataTypes.STRING(254),
            allowNull: false,
            set(value) {
                this.setDataValue('email', value?.trim().toLowerCase());
            },
            validate: {
                isEmail: true
            }
        },
        role: {
            type: DataTypes.STRING(20),
            allowNull: false,
            defaultValue: 'driver',
            validate: {
                isIn: [['admin', 'logist', 'driver']]
            }
        },
        passwordHash: {
            type: DataTypes.STRING(100),
            field: 'password_hash',
            allowNull: false
        },
        isActive: {
            type: DataTypes.BOOLEAN,
            field: 'is_active',
            allowNull: false,
            defaultValue: true
        }
    }, {
        tableName: 'users',
        timestamps: true,
        underscored: true,
        indexes: [
            {
                unique: true,
                fields: ['email']
            }
        ]
    });

    User.associate = (models) => {
        User.hasMany(models.RefreshSession, {
            foreignKey: 'userGuid',
            as: 'refreshSessions'
        });

        User.hasOne(models.Driver, {
            foreignKey: 'userGuid',
            as: 'driverProfile'
        });

        User.hasMany(models.Trip, {
            foreignKey: 'createdByGuid',
            as: 'createdTrips'
        });

        User.hasMany(models.TripEvent, {
            foreignKey: 'actorGuid',
            as: 'tripEvents'
        });

        User.hasMany(models.TripExpense, {
            foreignKey: 'createdByGuid',
            as: 'tripExpenses'
        });

        User.hasMany(models.TripAttachment, {
            foreignKey: 'uploadedByGuid',
            as: 'tripAttachments'
        });
    };

    return User;
};
