import { listUsers } from '../controllers/users/list.js';
import { createUser } from '../controllers/users/create.js';
import { updateUser } from '../controllers/users/update.js';

export default [
    { path: '/users', verb: 'get', handler: listUsers, authedOnly: true, roles: ['admin'] },
    { path: '/users', verb: 'post', handler: createUser, authedOnly: true, roles: ['admin'] },
    { path: '/users/:guid', verb: 'patch', handler: updateUser, authedOnly: true, roles: ['admin'] }
];
