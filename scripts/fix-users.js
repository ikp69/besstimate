const mysql = require("mysql2/promise");
require("dotenv").config({ path: ".env.local" });

async function fix() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectTimeout: 10000,
  });

  await connection.execute("UPDATE users SET is_active = 1 WHERE role = 'ENGINEER'");
  console.log("All engineer accounts set to is_active = 1.");
  await connection.end();
}

fix().catch(err => {
  console.error("Fix script error:", err);
  process.exit(1);
});
