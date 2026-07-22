// models/urlModel.js
const pool = require('../db/pool');

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

function toBase62(num) {
  let result = '';
  while (num > 0) {
    result = ALPHABET[num % 62] + result;
    num = Math.floor(num / 62);
  }
  return result || '0';
}

async function createUrl(longUrl) {
  // 1. Insert first so Postgres gives us an auto-increment id
  const insertResult = await pool.query(
    'INSERT INTO urls (long_url) VALUES ($1) RETURNING id',
    [longUrl]
  );
  const id = insertResult.rows[0].id;

  // 2. Encode the id, then update the row with the short_code
  const shortCode = toBase62(id);
  await pool.query(
    'UPDATE urls SET short_code = $1 WHERE id = $2',
    [shortCode, id]
  );

  return shortCode;
}

async function findByShortCode(shortCode) {
  const result = await pool.query(
    'SELECT * FROM urls WHERE short_code = $1',
    [shortCode]
  );
  return result.rows[0] || null;
}

async function incrementClickCount(shortCode) {
  await pool.query(
    'UPDATE urls SET click_count = click_count + 1 WHERE short_code = $1',
    [shortCode]
  );
}

module.exports = { createUrl, findByShortCode, incrementClickCount };