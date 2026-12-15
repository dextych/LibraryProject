import { DataTypes as SequelizeDataTypes } from 'sequelize';

export default (sequelize, DataTypes = SequelizeDataTypes) => {
    const RefreshSession = sequelize.define('RefreshSession', {
        guid: {
            type: DataTypes.UUID,
            field: 'id',
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        userGuid: {
            type: DataTypes.UUID,
            field: 'user_id',
            allowNull: false
        },
        tokenHash: {
            type: DataTypes.STRING(64),
            field: 'token_hash',
            allowNull: false,
            unique: true
        },
        expiresAt: {
            type: DataTypes.DATE,
            field: 'expires_at',
            allowNull: false
        },
        revokedAt: {
            type: DataTypes.DATE,
            field: 'revoked_at',
            allowNull: true
        }
    }, {
        tableName: 'refresh_sessions',
        timestamps: true,
        underscored: true
    });

    RefreshSession.associate = (models) => {
        RefreshSession.belongsTo(models.User, {
            foreignKey: 'userGuid',
            as: 'user'
        });
    };

    return RefreshSession;
};
