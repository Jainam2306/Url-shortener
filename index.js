// index.js
const express = require('express');
require('dotenv').config();

const app = express();
app.use(express.json());

const urlRoutes = require('./routes/urls');
app.use('/', urlRoutes);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));