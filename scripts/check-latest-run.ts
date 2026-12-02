import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import mysql from "mysql2/promise";

async function check() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  const [rows] = await conn.query<any[]>(
    "SELECT id, viability_output, sizing_output, bom_output FROM calculation_runs WHERE survey_id = ? ORDER BY created_at DESC LIMIT 1",
    ["srv-17101710202601"]
  );
  if (rows && rows.length > 0) {
    const v = typeof rows[0].viability_output === "string" ? JSON.parse(rows[0].viability_output) : rows[0].viability_output;
    const s = typeof rows[0].sizing_output === "string" ? JSON.parse(rows[0].sizing_output) : rows[0].sizing_output;
    const b = typeof rows[0].bom_output === "string" ? JSON.parse(rows[0].bom_output) : rows[0].bom_output;
    console.log("=== RUN ID ===", rows[0].id);
    for (const opt of s) {
      console.log(`\n--- OPTION: ${opt.optionType.toUpperCase()} ---`);
      console.log(`Power (kW): ${opt.powerKw} | Energy (kWh): ${opt.energyKwh} | Delivered: ${opt.deliveredEnergyKwh} kWh`);
      console.log(`CAPEX Ex-GST: Rs ${opt.financials.totalCapexLakhs}L | Inc-GST: Rs ${opt.financials.totalCapexIncGstLakhs}L`);
      console.log(`Simple Payback: ${opt.financials.simplePaybackYears} Years`);
      console.log(`Continuous Peak Autonomy: ${opt.peakLoadAutonomyHours} hrs | Stable Autonomy: ${opt.stableLoadAutonomyHours} hrs`);
      console.log(`Breakdown:`, JSON.stringify(opt.breakdown));
      console.log(`Autonomy: EOL Hours = ${opt.autonomyMetrics?.protectedReserveAutonomyEolHours}, isEolCompliant = ${opt.autonomyMetrics?.isEolCompliant}`);
    }
    await conn.end();
    process.exit(0);
  }
  await conn.end();
  process.exit(0);
}
check();
