const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
let accessToken = null;

export const setAccessToken = token => { accessToken = token; };

const request = async (path, options = {}, retry = true) => {
    const headers = new Headers(options.headers || {});
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
    if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');

    const response = await fetch(`${apiBase}${path}`, {
        ...options,
        headers,
        credentials: 'include'
    });
    const payload = response.status === 204 ? null : await response.json().catch(() => null);

    if (response.status === 401 && retry && !path.startsWith('/auth/')) {
        const refreshed = await request('/auth/refresh', { method: 'POST' }, false).catch(() => null);
        if (refreshed?.data?.accessToken) {
            accessToken = refreshed.data.accessToken;
            return request(path, options, false);
        }
        accessToken = null;
    }

    if (!response.ok) {
        const error = new Error(payload?.error?.message || 'Не удалось выполнить запрос');
        error.status = response.status;
        error.details = payload?.error?.details;
        throw error;
    }
    return payload;
};

export const api = {
    get: path => request(path),
    post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body ?? {}) }),
    patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
    delete: path => request(path, { method: 'DELETE' }),
    download: async (path, retry = true) => {
        const headers = new Headers();
        if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
        const response = await fetch(`${apiBase}${path}`, { headers, credentials: 'include' });
        if (response.status === 401 && retry) {
            const refreshed = await request('/auth/refresh', { method: 'POST' }, false).catch(() => null);
            if (refreshed?.data?.accessToken) {
                accessToken = refreshed.data.accessToken;
                return api.download(path, false);
            }
            accessToken = null;
        }
        if (!response.ok) {
            const payload = await response.json().catch(() => null);
            const error = new Error(payload?.error?.message || 'Не удалось скачать файл');
            error.status = response.status;
            throw error;
        }
        return response.blob();
    },
    request
};
