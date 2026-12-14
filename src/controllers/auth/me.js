import { catchAsync } from '../../infrastructure/errors/catchAsync.js';

export const me = catchAsync(async (req, res) => {
    res.json({ success: true, data: { user: req.user }, requestId: req.id });
});
