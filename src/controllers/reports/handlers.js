import { existsSync } from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import { catchAsync } from '../../infrastructure/errors/catchAsync.js';
import { AppError } from '../../infrastructure/errors/appError.js';
import { reportService } from '../../services/reportService.js';
import { buildTripsWorkbook } from '../../services/xlsxReportBuilder.js';

const queryRows = async query => (await reportService.trips(query)).items;
const columns = [
    ['Номер рейса', row => row.tripNumber], ['Статус', row => row.status], ['Дата начала', row => new Date(row.plannedStartAt).toLocaleString('ru-RU')],
    ['Контрагент', row => row.counterparty?.name || ''], ['Груз', row => row.cargo?.name || ''], ['Транспорт', row => row.vehicle?.plateNumber || ''],
    ['Водитель', row => row.driver?.fullName || ''], ['Пробег, км', row => row.actualDistanceKm ?? ''], ['Выручка, ₽', row => Number(row.revenue || 0)],
    ['Расходы, ₽', row => row.expenseTotal], ['Прибыль, ₽', row => row.profit]
];

export const reportHandlers = {
    dashboard: catchAsync(async (req, res) => res.json({ success: true, data: await reportService.dashboard(req.query), requestId: req.id })),
    trips: catchAsync(async (req, res) => res.json({ success: true, data: await reportService.trips(req.query), requestId: req.id })),
    xlsx: catchAsync(async (req, res) => {
        const rows = await queryRows(req.query);
        const buffer = buildTripsWorkbook({ columns, rows });
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename="logicore-trips.xlsx"');
        res.setHeader('Cache-Control', 'private, no-store');
        res.send(buffer);
    }),
    pdf: catchAsync(async (req, res) => {
        const rows = await queryRows(req.query);
        const fontCandidates = [process.env.PDF_FONT_PATH, path.resolve('C:/Windows/Fonts/arial.ttf'), '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'].filter(Boolean);
        const fontPath = fontCandidates.find(candidate => existsSync(candidate));
        if (!fontPath) throw new AppError('Для PDF не установлен шрифт с поддержкой кириллицы. Задайте PDF_FONT_PATH.', 'CONFIG_ERR', 503);
        const document = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32, font: fontPath, bufferPages: true });
        const chunks = [];
        document.on('data', chunk => chunks.push(chunk));
        const finished = new Promise((resolve, reject) => { document.on('end', resolve); document.on('error', reject); });
        document.font(fontPath).fontSize(16).text('Отчёт по рейсам LogiCore');
        document.moveDown(0.7).fontSize(8).text(`Сформирован: ${new Date().toLocaleString('ru-RU')} · записей: ${rows.length}`);
        const headers = columns.map(([header]) => header);
        const widths = [58, 58, 77, 100, 72, 58, 82, 48, 70, 75, 79];
        let y = 90;
        const drawHeader = () => {
            let x = 32;
            document.fontSize(7).fillColor('#4c45c1');
            headers.forEach((header, index) => { document.text(header, x, y, { width: widths[index], height: 24 }); x += widths[index]; });
            y += 25;
            document.fillColor('#202537');
        };
        drawHeader();
        rows.forEach((row, rowIndex) => {
            if (y > 555) { document.addPage(); y = 40; drawHeader(); }
            let x = 32;
            const values = columns.map(([, value]) => String(value(row) ?? ''));
            values.forEach((value, index) => { document.fontSize(7).text(value.slice(0, 55), x, y, { width: widths[index], height: 28, ellipsis: true }); x += widths[index]; });
            y += 30;
            if (rowIndex < rows.length - 1) document.moveTo(32, y - 4).lineTo(810, y - 4).strokeColor('#e8ebf2').stroke();
        });
        document.end();
        await finished;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="logicore-trips.pdf"');
        res.setHeader('Cache-Control', 'private, no-store');
        res.send(Buffer.concat(chunks));
    })
};
