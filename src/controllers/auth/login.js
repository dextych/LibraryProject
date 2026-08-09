import { authService } from '../../services/user/loginUserService.js';
import { catchAsync } from '../../infrastructure/errors/catchAsync.js';

export const login = catchAsync(async (req, res) => {
    const { user, token } = await authService.login(req.body);

    res.json({
        success: true,
        message: 'Вход выполнен',
        data: {
            user: {
                guid: user.guid,
                name: user.name,
                email: user.email
            },
            token,
            tokenType: 'Bearer'
        }
    });
});