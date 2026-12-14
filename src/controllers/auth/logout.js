import { authService } from '../../services/user/loginUserService.js';
import { catchAsync } from '../../infrastructure/errors/catchAsync.js';
import { clearRefreshCookie, readRefreshCookie } from './sessionCookie.js';

export const logout = catchAsync(async (req, res) => {
    await authService.logout(readRefreshCookie(req));
    clearRefreshCookie(res);
    res.json({ success: true, message: 'Сессия завершена', requestId: req.id });
});
