const mysql = require("mysql2/promise");
require("dotenv").config({ path: ".env.local" });

async function purge() {
  console.log("Connecting to MySQL host:", process.env.DB_HOST);
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectTimeout: 10000,
  });

  console.log("1. Deleting all survey assignments...");
  await connection.execute("DELETE FROM survey_assignments");

  console.log("2. Deleting all surveys...");
  await connection.execute("DELETE FROM surveys");

  console.log("3. Deleting all active sessions...");
  await connection.execute("DELETE FROM sessions");

  console.log("4. Deleting demo users except admin and ishwar...");
  await connection.execute("DELETE FROM users WHERE username NOT IN ('admin', 'ishwar')");

  console.log("5. Ensuring admin and ishwar are active...");
  await connection.execute("UPDATE users SET is_active = 1 WHERE username IN ('admin', 'ishwar')");

  const [users] = await connection.execute("SELECT id, username, full_name, role, is_active FROM users");
  console.log("Remaining users in database:", users);

  await connection.end();
  console.log("Purge complete!");
}

purge().catch(err => {
  console.error("Purge failed:", err);
  process.exit(1);
});
