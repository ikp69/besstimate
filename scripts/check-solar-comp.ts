import mysql from 'mysql2/promise';

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  const [rows] = await conn.query<any[]>(
    'SELECT viability_output FROM calculation_runs WHERE survey_id = ? ORDER BY created_at DESC LIMIT 1',
    ['srv-16101610202603']
  );
  if (rows.length > 0) {
    const v = typeof rows[0].viability_output === 'string' ? JSON.parse(rows[0].viability_output) : rows[0].viability_output;
    console.log('Viability Solar Comparison:', JSON.stringify(v.solarComparison, null, 2));
    console.log('Viability Net Savings (Lakhs):', (v.annualNetSavings / 100000).toFixed(2));
    console.log('Installed Cost (Lakhs):', (v.installedCostEstimate / 100000).toFixed(2));
    console.log('Payback (Years):', v.simplePaybackYears);
  }
  await conn.end();
}

main().catch(console.error);
