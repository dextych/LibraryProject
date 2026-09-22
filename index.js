import http from 'http';
import express from 'express';
import { config } from './config/config.js';
import sequeize from './config/sequelize.js';
import './src/models/index.js';
import routes from './src/routes/index.js';
import { errorHandler } from './src/infrastructure/errors/errorHandler.js';

const app = express();
app.use(express.json());
const server = http.createServer(app);

app.get('/', (req, res) => {
    res.send("Hello!");
});

app.use('/api', routes);

app.use(errorHandler);
try {
    await sequeize.authenticate();
    console.log("Db connect");

    server.listen(config.port, () => {
        console.log(`Server listen http://localhost:${config.port}`);
    });
} catch(error){
    console.error('Server init error: ', error);
}
