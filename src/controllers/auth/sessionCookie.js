import { config } from '../../../config/config.js';

const cookieName = 'logicore_refresh';
const durationUnits = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
const durationMatch = /^([1-9]\d*)([smhd])$/.exec(config.jwt.refreshExpiresIn);
const refreshMaxAgeMs = durationMatch ? Number(durationMatch[1]) * durationUnits[durationMatch[2]] : 7 * 24 * 60 * 60 * 1000;

export const readRefreshCookie = (req) => {
    const cookieHeader = req.headers.cookie || '';
    const cookie = cookieHeader.split(';').map(value => value.trim()).find(value => value.startsWith(`${cookieName}=`));
    if (!cookie) return null;
    try { return decodeURIComponent(cookie.slice(cookieName.length + 1)); }
    catch { return null; }
};

export const setRefreshCookie = (res, token) => {
    const flags = [
        `${cookieName}=${encodeURIComponent(token)}`,
        'Path=/api/auth',
        `Max-Age=${Math.floor(refreshMaxAgeMs / 1000)}`,
        'HttpOnly',
        'SameSite=Lax'
    ];
    if (config.env === 'production') flags.push('Secure');
    res.append('Set-Cookie', flags.join('; '));
};

export const clearRefreshCookie = (res) => {
    const flags = [`${cookieName}=`, 'Path=/api/auth', 'Max-Age=0', 'HttpOnly', 'SameSite=Lax'];
    if (config.env === 'production') flags.push('Secure');
    res.append('Set-Cookie', flags.join('; '));
};
