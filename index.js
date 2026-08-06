import http from 'http';
import express from 'express';
import { config } from './config/config.js';

const app = express();
const server = http.createServer(app);

app.get('/', (req, res) => {
    res.send("Hello!");
});

try {
    server.listen(config.port, () => {
        console.log(`Server listen http://localhost:${config.port}`);
    });
} catch(error){
    console.error('Server init error: ', error);
}
