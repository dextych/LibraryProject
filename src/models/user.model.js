import { DataTypes } from 'sequelize';

export default (sequelize, DataTypes) => {
    const User = sequelize.define('User', {
        guid: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
            unique: true
        },
        name: {
            type: DataTypes.STRING(100),
            allowNull: false,
            unique: true,
            validate: {
                len: {
                    args: [2, 100]
                }
            }
        },
        email: {
            type: DataTypes.STRING(100),
            allowNull: false,
            unique: false,
            validate: {
                isEmail: true
            }
        },
        role: {
            type: DataTypes.ENUM('user', 'logist', 'admin'),
            allowNull: false,
            defaultValue: 'user'
        },
        password: {
            type: DataTypes.STRING(100),
            allowNull: false,
            validate: {
                notEmpty: true,
                len: {
                    args: [6, 100]
                }
            }
        }
    },{
        timestamps: true,
        tableName: 'Users',
    });

    return User;
}