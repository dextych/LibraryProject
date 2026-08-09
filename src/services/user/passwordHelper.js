import bcrypt, { hash } from 'bcrypt';

const SALT_ROUNDS = 10;

export const hashPassword = async(password) => {
    return await bcrypt.hash(password, SALT_ROUNDS);
};

export const comparePassword = async(password, hashedPassword) => { //сравнение пароля введенного юзером и то что в бд
    return await bcrypt.compare(password, hashedPassword);
};