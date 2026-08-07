import http from 'http';
import express from 'express';
import { config } from './config/config.js';
import sequeize from './config/sequelize.js';
import './src/models/index.js';

const app = express();
const server = http.createServer(app);

app.get('/', (req, res) => {
    res.send("Hello!");
});

try {
    await sequeize.authenticate();
    console.log("Db connect");

    server.listen(config.port, () => {
        console.log(`Server listen http://localhost:${config.port}`);
    });
} catch(error){
    console.error('Server init error: ', error);
}
