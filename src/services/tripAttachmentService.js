import { randomUUID } from 'crypto';
import { mkdir, readFile, rm, writeFile } from 'fs/promises';
import path from 'path';
import { AppError } from '../infrastructure/errors/appError.js';
import { tripService } from './tripService.js';
import { tripAttachmentRepository } from '../repositories/tripAttachment/index.js';

const storageRoot = path.resolve(process.env.UPLOAD_DIR || 'var/uploads');
const supported = new Map([
    ['application/pdf', { extension: '.pdf', signature: bytes => bytes.subarray(0, 5).toString('ascii') === '%PDF-' }],
    ['image/jpeg', { extension: '.jpg', signature: bytes => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff }],
    ['image/png', { extension: '.png', signature: bytes => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) }],
    ['image/webp', { extension: '.webp', signature: bytes => bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP' }]
]);

export const tripAttachmentService = {
    async add(tripGuid, file, user) {
        const trip = await tripService.get(tripGuid, user);
        if (trip.status !== 'in_progress') throw new AppError('Вложения можно добавлять только во время рейса', 'CONFLICT', 409);
        const format = supported.get(file?.mimetype);
        if (!file?.buffer || !format || !format.signature(file.buffer)) throw new AppError('Допустимы только корректные PDF, JPEG, PNG или WebP файлы', 'VALID_ERR', 400);
        const safeOriginalName = String(file.originalname || 'вложение').split(/[\\/]/).pop().replace(/[\r\n\0]/g, '').slice(0, 200) || 'вложение';
        const relativePath = path.join('trips', trip.guid, `${randomUUID()}${format.extension}`);
        const absolutePath = path.resolve(storageRoot, relativePath);
        if (!absolutePath.startsWith(`${storageRoot}${path.sep}`)) throw new AppError('Некорректный путь файла', 'VALID_ERR', 400);
        await mkdir(path.dirname(absolutePath), { recursive: true });
        await writeFile(absolutePath, file.buffer, { flag: 'wx', mode: 0o600 });
        try {
            return await tripAttachmentRepository.create({
                tripGuid: trip.guid,
                uploadedByGuid: user.guid,
                fileName: safeOriginalName,
                storagePath: relativePath,
                mimeType: file.mimetype,
                fileSize: file.size
            });
        } catch (error) {
            await rm(absolutePath, { force: true });
            throw error;
        }
    },

    async get(tripGuid, attachmentGuid, user) {
        const trip = await tripService.get(tripGuid, user);
        const attachment = await tripAttachmentRepository.findByGuidAndTrip(attachmentGuid, trip.guid);
        if (!attachment) throw new AppError('Файл не найден', 'NOT_FOUND', 404);
        const absolutePath = path.resolve(storageRoot, attachment.storagePath);
        if (!absolutePath.startsWith(`${storageRoot}${path.sep}`)) throw new AppError('Файл не найден', 'NOT_FOUND', 404);
        let content;
        try { content = await readFile(absolutePath); }
        catch { throw new AppError('Файл недоступен', 'NOT_FOUND', 404); }
        return { attachment, content };
    }
};
