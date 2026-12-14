import { tripHandlers as handlers } from '../controllers/trips/handlers.js';
import multer from 'multer';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

export default [
    { path: '/trips', verb: 'get', handler: handlers.list, authedOnly: true },
    { path: '/trips', verb: 'post', handler: handlers.create, authedOnly: true, roles: ['admin', 'logist'] },
    { path: '/trips/:guid', verb: 'get', handler: handlers.get, authedOnly: true },
    { path: '/trips/:guid/route', verb: 'post', handler: handlers.calculateRoute, authedOnly: true, roles: ['admin', 'logist'] },
    { path: '/trips/:guid/rest-stops/search', verb: 'post', handler: handlers.searchRestStopPlaces, authedOnly: true, roles: ['admin', 'logist'] },
    { path: '/trips/:guid/rest-stops/address', verb: 'post', handler: handlers.lookupRestStopAddress, authedOnly: true, roles: ['admin', 'logist'] },
    { path: '/trips/:guid/rest-stops', verb: 'post', handler: handlers.confirmRestStop, authedOnly: true, roles: ['admin', 'logist'] },
    { path: '/trips/:guid/rest-stops/custom', verb: 'post', handler: handlers.addCustomRestStop, authedOnly: true, roles: ['admin', 'logist'] },
    { path: '/trips/:guid/rest-stops/:stopGuid', verb: 'delete', handler: handlers.removeRestStop, authedOnly: true, roles: ['admin', 'logist'] },
    { path: '/trips/:guid', verb: 'patch', handler: handlers.update, authedOnly: true, roles: ['admin', 'logist'] },
    { path: '/trips/:guid', verb: 'delete', handler: handlers.cancel, authedOnly: true, roles: ['admin', 'logist'] },
    { path: '/trips/:guid/start', verb: 'post', handler: handlers.start, authedOnly: true },
    { path: '/trips/:guid/actuals', verb: 'patch', handler: handlers.updateActuals, authedOnly: true },
    { path: '/trips/:guid/checkpoints', verb: 'post', handler: handlers.checkpoint, authedOnly: true },
    { path: '/trips/:guid/expenses', verb: 'post', handler: handlers.addExpense, authedOnly: true },
    { path: '/trips/:guid/complete', verb: 'post', handler: handlers.complete, authedOnly: true },
    { path: '/trips/:guid/attachments', verb: 'post', middleware: [upload.single('file')], handler: handlers.uploadAttachment, authedOnly: true },
    { path: '/trips/:guid/attachments/:attachmentGuid', verb: 'get', handler: handlers.downloadAttachment, authedOnly: true }
];
