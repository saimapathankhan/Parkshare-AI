const path = require("node:path");
const dotenv = require("dotenv");
const mysql = require("mysql2/promise");


dotenv.config({
  path: path.resolve(__dirname, "../.env.local"),
});

const pool = mysql.createPool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 33070),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || "parkshare_ai",
  waitForConnections: true,
  connectionLimit: 10,
});

module.exports = pool;