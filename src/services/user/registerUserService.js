import { create, findByName, findByEmail } from '../../repositories/user/index.js';
import { hashPassword } from './passwordHelper.js';
import { generateToken } from '../jwtService.js';
import { AppError } from '../../infrastructure/errors/appError.js';

export const userService = {
    async register(userData) {
        const { name, email, password } = userData;

        // 1. Валидация
        this.validateRegistrationData(userData);

        // 2. Проверка уникальности
        await this.checkUserUniqueness(name, email);

        // 3. Хеширование пароля
        const hashedPassword = await hashPassword(password);

        // 4. Создание пользователя
        const user = await create({
            name,
            email,
            password: hashedPassword
        });

        // 5. Генерация токена
        const token = generateToken({
            userId: user.guid,
            name: user.name,
            email: user.email
        });

        return { user, token };
    },

    validateRegistrationData({ name, email, password }) {
        if (!name || !email || !password) {
            throw new AppError(
                'Заполните обязательные поля',
                'VALID_ERR',
                400
            );
        }

        // Дополнительные проверки
        if (name.length < 3) {
            throw new AppError(
                'Имя должно быть не менее 3 символов',
                'VALID_ERR',
                400
            );
        }

        if (password.length < 6) {
            throw new AppError(
                'Пароль должен быть не менее 6 символов',
                'VALID_ERR',
                400
            );
        }
    },

    async checkUserUniqueness(name, email) {
        const [existingName, existingEmail] = await Promise.all([
            findByName(name),
            findByEmail(email)
        ]);

        if (existingName) {
            throw new AppError(
                'Пользователь с таким ником уже есть',
                'ERR_NAME_EXIST',
                409
            );
        }

        if (existingEmail) {
            throw new AppError(
                'Пользователь с таким email уже существует',
                'ERR_EMAIL_EXIST',
                409
            );
        }
    }
};