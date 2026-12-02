const mysql = require("mysql2/promise");
require("dotenv").config({ path: ".env.local" });
const crypto = require("crypto");

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, "sha512").toString("hex");
  return `${salt}:${hash}`;
}

async function migrate() {
  console.log("Connecting to MySQL host:", process.env.DB_HOST);
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectTimeout: 10000,
  });

  console.log("Connected to database:", process.env.DB_NAME);

  const queries = [
    `CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(50) NOT NULL UNIQUE,
      email VARCHAR(255) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      full_name VARCHAR(100) NOT NULL,
      role ENUM('SUPERADMIN', 'ADMIN', 'ENGINEER') NOT NULL DEFAULT 'ENGINEER',
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      must_change_password TINYINT(1) NOT NULL DEFAULT 0,
      last_login DATETIME NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS sessions (
      id VARCHAR(64) PRIMARY KEY,
      user_id INT NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS surveys (
      id VARCHAR(64) PRIMARY KEY,
      institution_name VARCHAR(255) NOT NULL,
      campus_name VARCHAR(255),
      location VARCHAR(255),
      created_by INT NULL,
      surveyor_name VARCHAR(100),
      status VARCHAR(50) NOT NULL DEFAULT 'DRAFT',
      priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
      data_quality_score INT NOT NULL DEFAULT 0,
      feasibility_status VARCHAR(20) NOT NULL DEFAULT 'AMBER',
      survey_data LONGTEXT,
      submitted_at DATETIME NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS survey_assignments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      survey_id VARCHAR(64) NOT NULL,
      engineer_id INT NOT NULL,
      assigned_by INT NOT NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
      assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_survey_assignment (survey_id),
      FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE,
      FOREIGN KEY (engineer_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS engineering_reviews (
      id INT AUTO_INCREMENT PRIMARY KEY,
      survey_id VARCHAR(64) NOT NULL,
      engineer_id INT NOT NULL,
      decision VARCHAR(50) NULL,
      comments TEXT NULL,
      assumptions_override JSON NULL,
      recalculated_results JSON NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_survey_review (survey_id),
      FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE,
      FOREIGN KEY (engineer_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS audit_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NULL,
      action VARCHAR(100) NOT NULL,
      resource_type VARCHAR(50) NOT NULL,
      resource_id VARCHAR(100) NULL,
      details JSON NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`
  ];

  for (const q of queries) {
    await connection.query(q);
  }
  console.log("Tables verified/created successfully.");

  // Seed default admin and initial engineer accounts if empty
  const [userRows] = await connection.query("SELECT COUNT(*) AS cnt FROM users");
  if (userRows[0].cnt === 0) {
    const adminPassHash = hashPassword("Admin@lithon123");
    const engineerPassHash = hashPassword("Ravi@123");
    const ishwarPassHash = hashPassword("7217832050");

    await connection.query(
      `INSERT INTO users (username, email, phone, password_hash, full_name, role, is_active, must_change_password) VALUES
      ('admin', 'admin@lithon.com', '9999999999', ?, 'Lith-On Administrator', 'ADMIN', 1, 0),
      ('ravi', 'ravi.k@lithon.com', '9876543210', ?, 'Ravi Kumar', 'ENGINEER', 1, 0),
      ('ishwar', 'ishwar@lithon.com', '7217832050', ?, 'Ishwar', 'ENGINEER', 1, 0)`,
      [adminPassHash, engineerPassHash, ishwarPassHash]
    );
    console.log("Seeded default users:");
    console.log("  - Admin: admin / Admin@lithon123");
    console.log("  - Engineer: ravi / Ravi@123");
    console.log("  - Engineer: ishwar / 7217832050");
  }

  await connection.end();
  console.log("Migration complete!");
}

migrate().catch((err) => {
  console.error("Migration error:", err);
  process.exit(1);
});
