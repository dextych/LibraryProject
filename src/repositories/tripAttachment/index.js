import db from '#db';

export const tripAttachmentRepository = {
    create(values, options) {
        return db.TripAttachment.create(values, options);
    },

    findByGuidAndTrip(attachmentGuid, tripGuid) {
        return db.TripAttachment.findOne({ where: { guid: attachmentGuid, tripGuid } });
    }
};
