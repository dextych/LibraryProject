import { authService } from '../../services/user/loginUserService.js';
import { catchAsync } from '../../infrastructure/errors/catchAsync.js';
import { readRefreshCookie, setRefreshCookie } from './sessionCookie.js';

export const refresh = catchAsync(async (req, res) => {
    const { user, accessToken, refreshToken } = await authService.refresh(readRefreshCookie(req));
    setRefreshCookie(res, refreshToken);
    res.json({ success: true, data: { user, accessToken, tokenType: 'Bearer' }, requestId: req.id });
});
