import { authService } from '../../services/user/loginUserService.js';
import { catchAsync } from '../../infrastructure/errors/catchAsync.js';
import { setRefreshCookie } from './sessionCookie.js';

export const login = catchAsync(async (req, res) => {
    const { user, accessToken, refreshToken } = await authService.login(req.body);
    setRefreshCookie(res, refreshToken);

    res.json({
        success: true,
        message: 'Вход выполнен',
        data: { user, accessToken, tokenType: 'Bearer' },
        requestId: req.id
    });
});
