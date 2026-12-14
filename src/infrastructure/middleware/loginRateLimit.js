const windowMs = 15 * 60 * 1000;
const maxAttempts = 8;
const attempts = new Map();

export const loginRateLimit = (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const current = attempts.get(key);
    if (!current || current.resetAt <= now) attempts.set(key, { count: 1, resetAt: now + windowMs });
    else {
        current.count += 1;
        if (current.count > maxAttempts) {
            res.setHeader('Retry-After', String(Math.ceil((current.resetAt - now) / 1000)));
            return res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: 'Слишком много попыток входа. Повторите позже.', requestId: req.id } });
        }
    }
    if (attempts.size > 10000) for (const [address, entry] of attempts) if (entry.resetAt <= now) attempts.delete(address);
    next();
};
