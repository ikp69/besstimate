const mysql = require("mysql2/promise");
require("dotenv").config({ path: ".env.local" });

async function clearDemoSurveys() {
  console.log("Connecting to MySQL host:", process.env.DB_HOST);
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectTimeout: 10000,
  });

  console.log("Purging all demo surveys and assignments from database...");
  await connection.execute("DELETE FROM survey_assignments");
  await connection.execute("DELETE FROM surveys");
  
  console.log("Successfully cleared all demo surveys and assignments!");
  await connection.end();
}

clearDemoSurveys().catch(err => {
  console.error("Purge error:", err);
  process.exit(1);
});
