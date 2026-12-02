const mysql = require("mysql2/promise");
require("dotenv").config({ path: ".env.local" });

async function addConstraints() {
  console.log("Connecting to database host:", process.env.DB_HOST);
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectTimeout: 10000,
  });

  try {
    // 1. Inspect duplicate assignments
    const [dupAssignments] = await connection.query(
      "SELECT survey_id, COUNT(*) AS cnt FROM survey_assignments GROUP BY survey_id HAVING cnt > 1"
    );
    console.log("Duplicate assignments found:", dupAssignments.length);

    // 2. Check if uq_survey_assignment index already exists
    const [assignmentIndexes] = await connection.query(
      "SHOW INDEX FROM survey_assignments WHERE Key_name = 'uq_survey_assignment'"
    );
    if (assignmentIndexes.length === 0) {
      console.log("Adding UNIQUE KEY uq_survey_assignment (survey_id)...");
      await connection.query(
        "ALTER TABLE survey_assignments ADD UNIQUE KEY uq_survey_assignment (survey_id)"
      );
      console.log("✓ UNIQUE KEY uq_survey_assignment added successfully.");
    } else {
      console.log("UNIQUE KEY uq_survey_assignment already exists.");
    }

    // 3. Inspect duplicate reviews
    const [dupReviews] = await connection.query(
      "SELECT survey_id, COUNT(*) AS cnt FROM engineering_reviews GROUP BY survey_id HAVING cnt > 1"
    );
    console.log("Duplicate reviews found:", dupReviews.length);

    // 4. Check if uq_survey_review index already exists
    const [reviewIndexes] = await connection.query(
      "SHOW INDEX FROM engineering_reviews WHERE Key_name = 'uq_survey_review'"
    );
    if (reviewIndexes.length === 0) {
      console.log("Adding UNIQUE KEY uq_survey_review (survey_id)...");
      await connection.query(
        "ALTER TABLE engineering_reviews ADD UNIQUE KEY uq_survey_review (survey_id)"
      );
      console.log("✓ UNIQUE KEY uq_survey_review added successfully.");
    } else {
      console.log("UNIQUE KEY uq_survey_review already exists.");
    }
  } catch (err) {
    console.error("Migration error:", err);
    process.exit(1);
  } finally {
    await connection.end();
  }
}

addConstraints();
