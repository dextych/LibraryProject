import { tripService } from '../../services/tripService.js';
import { tripAttachmentService } from '../../services/tripAttachmentService.js';
import { catchAsync } from '../../infrastructure/errors/catchAsync.js';

export const tripHandlers = {
    list: catchAsync(async (req, res) => {
        const data = await tripService.list(req.query, req.user);
        res.json({ success: true, data, requestId: req.id });
    }),
    get: catchAsync(async (req, res) => {
        const item = await tripService.get(req.params.guid, req.user);
        res.json({ success: true, data: { item }, requestId: req.id });
    }),
    calculateRoute: catchAsync(async (req, res) => {
        const data = await tripService.calculateRoute(req.params.guid, req.user);
        res.json({ success: true, data, requestId: req.id });
    }),
    confirmRestStop: catchAsync(async (req, res) => {
        const item = await tripService.confirmRestStop(req.params.guid, req.body, req.user);
        res.status(201).json({ success: true, data: { item }, requestId: req.id });
    }),
    searchRestStopPlaces: catchAsync(async (req, res) => {
        const data = await tripService.searchRestStopPlaces(req.params.guid, req.body, req.user);
        res.json({ success: true, data, requestId: req.id });
    }),
    lookupRestStopAddress: catchAsync(async (req, res) => {
        const data = await tripService.lookupRestStopAddress(req.params.guid, req.body, req.user);
        res.json({ success: true, data, requestId: req.id });
    }),
    addCustomRestStop: catchAsync(async (req, res) => {
        const item = await tripService.addCustomRestStop(req.params.guid, req.body, req.user);
        res.status(201).json({ success: true, data: { item }, requestId: req.id });
    }),
    removeRestStop: catchAsync(async (req, res) => {
        const item = await tripService.removeRestStop(req.params.guid, req.params.stopGuid, req.user);
        res.json({ success: true, data: { item }, requestId: req.id });
    }),
    create: catchAsync(async (req, res) => {
        const item = await tripService.create(req.body, req.user);
        res.status(201).json({ success: true, data: { item }, requestId: req.id });
    }),
    update: catchAsync(async (req, res) => {
        const item = await tripService.update(req.params.guid, req.body, req.user);
        res.json({ success: true, data: { item }, requestId: req.id });
    }),
    cancel: catchAsync(async (req, res) => {
        const item = await tripService.cancel(req.params.guid, req.user);
        res.json({ success: true, data: { item }, requestId: req.id });
    }),
    start: catchAsync(async (req, res) => {
        const item = await tripService.start(req.params.guid, req.user);
        res.json({ success: true, data: { item }, requestId: req.id });
    }),
    updateActuals: catchAsync(async (req, res) => {
        const item = await tripService.updateActuals(req.params.guid, req.body, req.user);
        res.json({ success: true, data: { item }, requestId: req.id });
    }),
    checkpoint: catchAsync(async (req, res) => {
        const item = await tripService.addCheckpoint(req.params.guid, req.body, req.user);
        res.status(201).json({ success: true, data: { item }, requestId: req.id });
    }),
    addExpense: catchAsync(async (req, res) => {
        const item = await tripService.addExpense(req.params.guid, req.body, req.user);
        res.status(201).json({ success: true, data: { item }, requestId: req.id });
    }),
    complete: catchAsync(async (req, res) => {
        const item = await tripService.complete(req.params.guid, req.user);
        res.json({ success: true, data: { item }, requestId: req.id });
    }),
    uploadAttachment: catchAsync(async (req, res) => {
        const item = await tripAttachmentService.add(req.params.guid, req.file, req.user);
        res.status(201).json({ success: true, data: { item: { guid: item.guid, fileName: item.fileName, mimeType: item.mimeType, fileSize: item.fileSize, createdAt: item.createdAt } }, requestId: req.id });
    }),
    downloadAttachment: catchAsync(async (req, res) => {
        const { attachment, content } = await tripAttachmentService.get(req.params.guid, req.params.attachmentGuid, req.user);
        const safeName = attachment.fileName.replace(/[\r\n"\\]/g, '_');
        const asciiName = safeName.replace(/[^\x20-\x7E]/g, '_').slice(0, 120) || 'attachment';
        res.setHeader('Content-Type', attachment.mimeType);
        res.setHeader('Content-Length', content.length);
        res.setHeader('Content-Disposition', `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');
        res.send(content);
    })
};
