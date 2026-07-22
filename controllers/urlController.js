// controllers/urlController.js
const { createUrl, findByShortCode, incrementClickCount } = require('../models/urlModel');

async function handleCreateUrl(req, res) {
  const { longUrl } = req.body;

  if (!longUrl) {
    return res.status(400).json({ error: 'longUrl is required' });
  }

  try {
    new URL(longUrl); // throws if invalid
  } catch {
    return res.status(400).json({ error: 'Invalid URL format' });
  }

  try {
    const shortCode = await createUrl(longUrl);
    res.status(201).json({
      shortCode,
      shortUrl: `${req.protocol}://${req.get('host')}/${shortCode}`,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
}

async function handleRedirect(req, res) {
  const { shortCode } = req.params;

  try {
    const url = await findByShortCode(shortCode);

    if (!url) {
      return res.status(404).json({ error: 'Short URL not found' });
    }

    await incrementClickCount(shortCode);
    res.redirect(302, url.long_url);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
}

module.exports = { handleCreateUrl, handleRedirect };