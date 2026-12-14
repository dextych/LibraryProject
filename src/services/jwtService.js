import jwt from 'jsonwebtoken';
import { config } from '../../config/config.js';

export const generateToken = (payload) => jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.accessExpiresIn
});

export const generateRefreshToken = (payload) => jwt.sign(payload, config.jwt.refreshSecret, {
    expiresIn: config.jwt.refreshExpiresIn
});

export const verifyToken = (token) => jwt.verify(token, config.jwt.secret);
export const verifyRefreshToken = (token) => jwt.verify(token, config.jwt.refreshSecret);
export const decodeToken = (token) => jwt.decode(token);
