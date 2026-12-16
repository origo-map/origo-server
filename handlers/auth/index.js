const express = require('express');
const authorize = require('./authorize');
const access_token = require('./access_token');
const callback = require('./callback');
const login = require('./login');
const authRouter = express.Router();

authRouter.get('/authorize', authorize);
authRouter.post('/access_token', access_token);
authRouter.get('/login', login);
authRouter.get('/callback', callback);

module.exports = authRouter;