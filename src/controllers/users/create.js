import { userService } from '../../services/user/registerUserService.js';
import { catchAsync } from '../../infrastructure/errors/catchAsync.js';

export const createUser = catchAsync(async (req, res) => {
    const user = await userService.createByAdmin(req.body);
    res.status(201).json({ success: true, data: { user }, requestId: req.id });
});
