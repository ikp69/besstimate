const mysql = require("mysql2/promise");
require("dotenv").config({ path: ".env.local" });

async function seed() {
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

  const sampleSurveys = [
    {
      id: "srv-001",
      institution_name: "Greenfield University",
      campus_name: "Main Campus",
      location: "123 Education Lane, Sector 62, Noida, Uttar Pradesh 201309",
      created_by: 3, // Ishwar Kumar Pal
      surveyor_name: "Ishwar Kumar Pal",
      status: "SUBMITTED",
      priority: "HIGH",
      data_quality_score: 92,
      feasibility_status: "GREEN",
      submitted_at: "2026-10-06 14:30:00",
      assignee_id: 3,
      survey_data: {
        survey: {
          id: "srv-001",
          institutionName: "Greenfield University",
          campusName: "Main Campus",
          address: "123 Education Lane, Sector 62, Noida, Uttar Pradesh 201309",
          surveyorName: "Ishwar Kumar Pal",
          surveyorPhone: "7217832050",
          status: "submitted",
          completionPct: 92,
          surveyDate: "2026-10-06",
          syncStatus: "uploaded"
        },
        electrical: {
          connectionType: "HT",
          sanctionedLoadKw: 500,
          contractDemandKva: 600,
          transformerKva: 1000,
          transformerMake: "Schneider Electric",
          incomerCount: 2
        },
        loads: [
          { id: "l-1", category: "hvac", equipmentName: "Split ACs (1.5T)", quantity: 30, ratedKw: 1.5, isCritical: false, usageHours: 8 },
          { id: "l-2", category: "hvac", equipmentName: "Centralised HVAC", quantity: 1, ratedKw: 80, isCritical: false, usageHours: 10 },
          { id: "l-3", category: "lighting", equipmentName: "LED Panels", quantity: 500, ratedKw: 0.04, isCritical: true, usageHours: 12 },
          { id: "l-4", category: "it", equipmentName: "Desktop PCs", quantity: 200, ratedKw: 0.3, isCritical: true, usageHours: 8 },
          { id: "l-5", category: "labs", equipmentName: "Lab Equipment", quantity: 50, ratedKw: 0.5, isCritical: true, usageHours: 6 },
          { id: "l-6", category: "pumps", equipmentName: "Water Pumps", quantity: 4, ratedKw: 7.5, isCritical: true, usageHours: 4 },
          { id: "l-7", category: "hostel", equipmentName: "Geysers", quantity: 50, ratedKw: 2.0, isCritical: false, usageHours: 2 },
          { id: "l-8", category: "kitchen", equipmentName: "Commercial Kitchen", quantity: 1, ratedKw: 40, isCritical: false, usageHours: 6 },
          { id: "l-9", category: "ev", equipmentName: "EV Chargers (7.4kW)", quantity: 4, ratedKw: 7.4, isCritical: false, usageHours: 4 },
          { id: "l-10", category: "it", equipmentName: "Network & Servers", quantity: 1, ratedKw: 15, isCritical: true, usageHours: 24 }
        ],
        backupReq: {
          requiredBackupHours: 2,
          totalCriticalKw: 150.0,
          totalCriticalKwh: 300.0
        },
        feasibility: {
          areaLengthM: 12,
          areaWidthM: 6,
          truckAccess: true,
          craneAccess: true,
          locationType: "outdoor"
        },
        dgSets: [
          { id: "dg-1", kvaRating: 500, fuelType: "diesel", specificFuelConsumption: 0.28, operatingHoursPerYear: 350 }
        ],
        solar: {
          kwpInstalled: 250,
          netMetering: true
        },
        tariff: {
          energyChargePerKwh: 8.5,
          demandChargePerKvaMonth: 350,
          todSlabs: [
            { name: "Peak", rate: 11.0, startHour: 18, endHour: 22 },
            { name: "Off-Peak", rate: 6.0, startHour: 22, endHour: 6 }
          ]
        }
      }
    },
    {
      id: "srv-002",
      institution_name: "Heritage Public School",
      campus_name: "North Campus",
      location: "7 Civil Lines, Near Ridge Road, Delhi 110054",
      created_by: 3,
      surveyor_name: "Ishwar Kumar Pal",
      status: "UNDER_ENGINEERING_REVIEW",
      priority: "NORMAL",
      data_quality_score: 85,
      feasibility_status: "AMBER",
      submitted_at: "2026-10-07 11:15:00",
      assignee_id: 3,
      survey_data: {
        survey: {
          id: "srv-002",
          institutionName: "Heritage Public School",
          campusName: "North Campus",
          address: "7 Civil Lines, Near Ridge Road, Delhi 110054",
          surveyorName: "Ishwar Kumar Pal",
          surveyorPhone: "7217832050",
          status: "submitted",
          completionPct: 85,
          surveyDate: "2026-10-07",
          syncStatus: "uploaded"
        },
        electrical: {
          connectionType: "LT",
          sanctionedLoadKw: 150,
          contractDemandKva: 180,
          transformerKva: 250
        },
        loads: [
          { id: "l-1", category: "lighting", equipmentName: "Classroom Lights", quantity: 300, ratedKw: 0.03, isCritical: true, usageHours: 8 },
          { id: "l-2", category: "hvac", equipmentName: "Staff Room ACs", quantity: 10, ratedKw: 1.5, isCritical: false, usageHours: 6 },
          { id: "l-3", category: "it", equipmentName: "Computer Lab", quantity: 40, ratedKw: 0.25, isCritical: true, usageHours: 6 },
          { id: "l-4", category: "pumps", equipmentName: "Drinking Water Pump", quantity: 2, ratedKw: 3.7, isCritical: true, usageHours: 3 }
        ],
        backupReq: {
          requiredBackupHours: 3,
          totalCriticalKw: 26.4,
          totalCriticalKwh: 79.2
        },
        feasibility: {
          areaLengthM: 8,
          areaWidthM: 4,
          truckAccess: true,
          craneAccess: false,
          locationType: "outdoor"
        },
        dgSets: [
          { id: "dg-1", kvaRating: 125, fuelType: "diesel", specificFuelConsumption: 0.3, operatingHoursPerYear: 200 }
        ]
      }
    },
    {
      id: "srv-003",
      institution_name: "Amity University",
      campus_name: "Noida Campus",
      location: "Sector 125, Express Highway, Noida, Uttar Pradesh 201313",
      created_by: 1, // Admin
      surveyor_name: "Ravi Kumar",
      status: "REVIEWED",
      priority: "CRITICAL",
      data_quality_score: 96,
      feasibility_status: "GREEN",
      submitted_at: "2026-10-05 16:45:00",
      assignee_id: 3,
      survey_data: {
        survey: {
          id: "srv-003",
          institutionName: "Amity University",
          campusName: "Noida Campus",
          address: "Sector 125, Express Highway, Noida, Uttar Pradesh 201313",
          surveyorName: "Ravi Kumar",
          surveyorPhone: "9876543210",
          status: "submitted",
          completionPct: 96,
          surveyDate: "2026-10-05",
          syncStatus: "uploaded"
        },
        electrical: {
          connectionType: "HT",
          sanctionedLoadKw: 1200,
          contractDemandKva: 1500,
          transformerKva: 2000,
          transformerMake: "ABB Power"
        },
        loads: [
          { id: "l-1", category: "hvac", equipmentName: "Central Chiller 200TR", quantity: 2, ratedKw: 160, isCritical: false, usageHours: 14 },
          { id: "l-2", category: "it", equipmentName: "Central Data Center", quantity: 1, ratedKw: 80, isCritical: true, usageHours: 24 },
          { id: "l-3", category: "lighting", equipmentName: "Campus Lighting", quantity: 1200, ratedKw: 0.04, isCritical: true, usageHours: 12 },
          { id: "l-4", category: "pumps", equipmentName: "STP & Water Filtration", quantity: 6, ratedKw: 11, isCritical: true, usageHours: 8 }
        ],
        backupReq: {
          requiredBackupHours: 4,
          totalCriticalKw: 194.0,
          totalCriticalKwh: 776.0
        },
        feasibility: {
          areaLengthM: 20,
          areaWidthM: 10,
          truckAccess: true,
          craneAccess: true,
          locationType: "outdoor"
        },
        dgSets: [
          { id: "dg-1", kvaRating: 1000, fuelType: "diesel", specificFuelConsumption: 0.27, operatingHoursPerYear: 400 }
        ],
        solar: {
          kwpInstalled: 600,
          netMetering: true
        }
      }
    }
  ];

  for (const s of sampleSurveys) {
    await connection.execute(
      `INSERT INTO surveys (id, institution_name, campus_name, location, created_by, surveyor_name, status, priority, data_quality_score, feasibility_status, survey_data, submitted_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
       institution_name = VALUES(institution_name),
       campus_name = VALUES(campus_name),
       location = VALUES(location),
       created_by = VALUES(created_by),
       surveyor_name = VALUES(surveyor_name),
       status = VALUES(status),
       priority = VALUES(priority),
       data_quality_score = VALUES(data_quality_score),
       feasibility_status = VALUES(feasibility_status),
       survey_data = VALUES(survey_data),
       submitted_at = VALUES(submitted_at),
       updated_at = NOW()`,
      [
        s.id,
        s.institution_name,
        s.campus_name,
        s.location,
        s.created_by,
        s.surveyor_name,
        s.status,
        s.priority,
        s.data_quality_score,
        s.feasibility_status,
        JSON.stringify(s.survey_data),
        s.submitted_at
      ]
    );

    if (s.assignee_id) {
      await connection.execute(
        `INSERT INTO survey_assignments (survey_id, engineer_id, assigned_by, status, assigned_at)
         VALUES (?, ?, 1, 'ASSIGNED', NOW())
         ON DUPLICATE KEY UPDATE
         engineer_id = VALUES(engineer_id),
         assigned_by = VALUES(assigned_by),
         updated_at = NOW()`,
        [s.id, s.assignee_id]
      );
    }

    console.log(`Successfully seeded survey ${s.id}: ${s.institution_name}`);
  }

  await connection.end();
  console.log("Database seeding completed!");
}

seed().catch(err => {
  console.error("Seeding error:", err);
  process.exit(1);
});
