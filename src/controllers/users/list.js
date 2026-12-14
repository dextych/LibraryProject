import { userService } from '../../services/user/registerUserService.js';
import { catchAsync } from '../../infrastructure/errors/catchAsync.js';

export const listUsers = catchAsync(async (req, res) => {
    const data = await userService.list(req.query);
    res.json({ success: true, data, requestId: req.id });
});
