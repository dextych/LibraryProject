import { createReferenceHandlers } from '../controllers/referenceData/handlers.js';

const managers = ['admin', 'logist'];
const resources = ['vehicles', 'drivers', 'cargo', 'counterparties'];

export default resources.flatMap(type => {
    const handlers = createReferenceHandlers(type);
    return [
        { path: `/${type}`, verb: 'get', handler: handlers.list, authedOnly: true, roles: managers },
        { path: `/${type}`, verb: 'post', handler: handlers.create, authedOnly: true, roles: managers },
        { path: `/${type}/:guid`, verb: 'get', handler: handlers.get, authedOnly: true, roles: managers },
        { path: `/${type}/:guid`, verb: 'patch', handler: handlers.update, authedOnly: true, roles: managers },
        { path: `/${type}/:guid`, verb: 'delete', handler: handlers.archive, authedOnly: true, roles: managers }
    ];
});
