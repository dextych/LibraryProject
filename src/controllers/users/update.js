import { userService } from '../../services/user/registerUserService.js';
import { catchAsync } from '../../infrastructure/errors/catchAsync.js';

export const updateUser = catchAsync(async (req, res) => {
    const user = await userService.updateByAdmin(req.params.guid, req.body, req.user.guid);
    res.json({ success: true, data: { user }, requestId: req.id });
});
