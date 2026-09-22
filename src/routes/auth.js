import { login } from '../controllers/auth/login.js';
import { register } from '../controllers/auth/register.js';

export default [
    {
        path: '/auth/login',
        verb: 'post',
        handler: login,
        authedOnly: false,
    },
    {
        path: '/auth/registration',
        verb: 'post',
        handler: register,
        authedOnly: false,
    },
];