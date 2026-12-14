import { referenceDataService } from '../../services/referenceDataService.js';
import { catchAsync } from '../../infrastructure/errors/catchAsync.js';

export const createReferenceHandlers = (type) => ({
    list: catchAsync(async (req, res) => {
        const data = await referenceDataService.list(type, req.query);
        res.json({ success: true, data, requestId: req.id });
    }),
    get: catchAsync(async (req, res) => {
        const record = await referenceDataService.get(type, req.params.guid);
        res.json({ success: true, data: { item: record }, requestId: req.id });
    }),
    create: catchAsync(async (req, res) => {
        const item = await referenceDataService.create(type, req.body);
        res.status(201).json({ success: true, data: { item }, requestId: req.id });
    }),
    update: catchAsync(async (req, res) => {
        const item = await referenceDataService.update(type, req.params.guid, req.body);
        res.json({ success: true, data: { item }, requestId: req.id });
    }),
    archive: catchAsync(async (req, res) => {
        const item = await referenceDataService.archive(type, req.params.guid);
        res.json({ success: true, data: { item }, requestId: req.id });
    })
});
