import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Sequelize } from 'sequelize';
import sequelize from '../../config/sequelize.js';

const modelsDirectory = path.dirname(fileURLToPath(import.meta.url));
const db = {
    Sequelize,
    sequelize
};

const loadModelInitializers = async () => {
    const modelFiles = (await readdir(modelsDirectory))
        .filter(fileName => fileName.endsWith('.model.js'))
        .sort();

    const modelModules = await Promise.all(
        modelFiles.map(async fileName => {
            const modelPath = path.join(modelsDirectory, fileName);
            const modelUrl = pathToFileURL(modelPath);

            return import(modelUrl.href);
        })
    );

    return modelModules.map(modelModule => modelModule.default);
};

const initializeModels = async () => {
    const modelInitializers = await loadModelInitializers();
    const models = modelInitializers.map(initialize => initialize(sequelize, Sequelize.DataTypes));

    for (const model of models) {
        db[model.name] = model;
    }

    for (const model of models) {
        if (typeof model.associate === 'function') {
            model.associate(db);
        }
    }

    return db;
};

export { sequelize };
export default await initializeModels();
