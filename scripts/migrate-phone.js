const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

// Load .env.local
const envFile = fs.readFileSync(path.join(__dirname, '../.env.local'), 'utf8');
envFile.split('\n').forEach(line => {
  const parts = line.split('=');
  const k = parts[0];
  const v = parts.slice(1).join('=');
  if (k && v) process.env[k.trim()] = v.trim();
});

async function migrate() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  console.log('Connected to MySQL database!');

  // 1. Add phone column to users table if not exists
  const [userCols] = await conn.query("SHOW COLUMNS FROM users LIKE 'phone'");
  if (userCols.length === 0) {
    await conn.query("ALTER TABLE users ADD COLUMN phone VARCHAR(20) UNIQUE AFTER email");
    console.log("Added 'phone' column to users table.");
  } else {
    console.log("'phone' column already exists in users table.");
  }

  // Set default phone numbers for active accounts
  await conn.query("UPDATE users SET phone = '9876543210' WHERE username = 'ishwar' AND (phone IS NULL OR phone = '')");
  await conn.query("UPDATE users SET phone = '9999999999' WHERE username = 'admin' AND (phone IS NULL OR phone = '')");
  console.log("Updated default phone numbers for admin (9999999999) & ishwar (9876543210).");

  // 2. Add surveyor_phone column to surveys table if not exists
  const [surveyCols] = await conn.query("SHOW COLUMNS FROM surveys LIKE 'surveyor_phone'");
  if (surveyCols.length === 0) {
    await conn.query("ALTER TABLE surveys ADD COLUMN surveyor_phone VARCHAR(20) AFTER surveyor_name");
    console.log("Added 'surveyor_phone' column to surveys table.");
  } else {
    console.log("'surveyor_phone' column already exists in surveys table.");
  }

  await conn.end();
  console.log("Migration complete!");
}

migrate().catch(e => {
  console.error("Migration failed:", e);
  process.exit(1);
});
