import { DataTypes as SequelizeDataTypes } from 'sequelize';

export default (sequelize, DataTypes = SequelizeDataTypes) => {
    const TripAttachment = sequelize.define('TripAttachment', {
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
        uploadedByGuid: {
            type: DataTypes.UUID,
            field: 'uploaded_by_id',
            allowNull: false
        },
        fileName: {
            type: DataTypes.STRING(255),
            field: 'file_name',
            allowNull: false
        },
        storagePath: {
            type: DataTypes.STRING(500),
            field: 'storage_path',
            allowNull: false
        },
        mimeType: {
            type: DataTypes.STRING(100),
            field: 'mime_type',
            allowNull: false
        },
        fileSize: {
            type: DataTypes.BIGINT,
            field: 'file_size',
            allowNull: false
        }
    }, {
        tableName: 'trip_attachments',
        timestamps: true,
        underscored: true
    });

    TripAttachment.associate = (models) => {
        TripAttachment.belongsTo(models.Trip, {
            foreignKey: 'tripGuid',
            as: 'trip'
        });

        TripAttachment.belongsTo(models.User, {
            foreignKey: 'uploadedByGuid',
            as: 'uploadedBy'
        });
    };

    return TripAttachment;
};
