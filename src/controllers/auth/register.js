import { userService } from '../../services/user/registerUserService.js';
import { catchAsync } from '../../infrastructure/errors/catchAsync.js';

export const register = catchAsync(async (req, res) => {
    const { user, token } = await userService.register(req.body);

    res.status(201).json({
        success: true,
        message: 'Пользователь успешно создан',
        data: {
            user: {
                guid: user.guid,
                name: user.name,
                role: user.role,
                email: user.email
            },
            token,
            tokenType: 'Bearer'
        }
    });
});