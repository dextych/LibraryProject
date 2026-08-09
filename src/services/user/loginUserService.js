import { findByName, findByEmail } from '../../repositories/user/index.js';
import { hashPassword, comparePassword } from './passwordHelper.js';
import { generateToken } from '../jwtService.js';
import { AppError } from '../../infrastructure/errors/appError.js';

export const authService = {
    async register(userData) {
        const { name, email, password } = userData;

        // Валидация
        if (!name || !email || !password) {
            throw new AppError('Заполните обязательные поля', 'VALID_ERR', 400);
        }

        // Проверка уникальности
        const existingUser = await findByName(name);
        if (existingUser) {
            throw new AppError('Пользователь с таким ником уже есть', 'ERR_NAME_EXIST', 409);
        }

        // Создание
        const hashedPassword = await hashPassword(password);
        const user = await create({ name, email, password: hashedPassword });
        const token = this.generateTokenForUser(user);

        return { user, token };
    },

    async login(credentials) {
        const { name, password } = credentials;

        // Валидация
        if (!name || !password) {
            throw new AppError('Заполните обязательные поля', 'VALID_ERR', 400);
        }

        // Поиск пользователя
        const user = await findByName(name, { raw: true });
        if (!user) {
            throw new AppError('Пользователь не найден', 'ERR_NOT_FOUND', 400);
        }

        // Проверка пароля
        const isPasswordValid = await comparePassword(password, user.password);
        if (!isPasswordValid) {
            throw new AppError('Неверный пароль', 'INVALID_PASS', 400);
        }

        // Генерация токена
        const token = this.generateTokenForUser(user);

        return { user, token };
    },

    // Общий метод для генерации токена
    generateTokenForUser(user) {
        return generateToken({
            userId: user.guid,
            name: user.name,
            email: user.email
        });
    }
};