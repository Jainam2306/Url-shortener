
// routes/urls.js
const express = require('express');
const router = express.Router();
const { handleCreateUrl, handleRedirect } = require('../controllers/urlController');

router.post('/api/urls', handleCreateUrl);
router.get('/:shortCode', handleRedirect);

module.exports = router;