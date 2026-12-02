const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

// 1. Update src/domain/auth/roles.ts
const rolesPath = path.join(root, 'src/domain/auth/roles.ts');
let rolesContent = fs.readFileSync(rolesPath, 'utf8');
if (!rolesContent.includes('phone?:')) {
  rolesContent = rolesContent.replace(
    '  must_change_password: number;',
    '  phone?: string | null;\n  must_change_password: number;'
  );
  fs.writeFileSync(rolesPath, rolesContent);
  console.log('Updated src/domain/auth/roles.ts');
}

// 2. Update src/lib/auth.ts
const authPath = path.join(root, 'src/lib/auth.ts');
let authContent = fs.readFileSync(authPath, 'utf8');
authContent = authContent.replace('  email: string;', '  email: string;\n  phone?: string | null;');
authContent = authContent.replace(
  'SELECT u.id, u.username, u.email, u.full_name, u.role, u.is_active, u.must_change_password, u.last_login',
  'SELECT u.id, u.username, u.email, u.phone, u.full_name, u.role, u.is_active, u.must_change_password, u.last_login'
);
authContent = authContent.replace(
  'email: parsed.email || "engineer@lithon.local",',
  'email: parsed.email || "engineer@lithon.local",\n            phone: parsed.phone || "9876543210",'
);
fs.writeFileSync(authPath, authContent);
console.log('Updated src/lib/auth.ts');

// 3. Update src/app/api/auth/login/route.ts
const loginRoutePath = path.join(root, 'src/app/api/auth/login/route.ts');
let loginRoute = fs.readFileSync(loginRoutePath, 'utf8');
loginRoute = loginRoute.replace('const { username, password } = await request.json();', 'const { identifier, username, phone, password } = await request.json();\n    const loginId = (identifier || phone || username || "").trim();');
loginRoute = loginRoute.replace('if (!username || !password) {', 'if (!loginId || !password) {');
loginRoute = loginRoute.replace('error: "Username and password are required."', 'error: "Phone number/email and password are required."');
loginRoute = loginRoute.replace(
  'SELECT id, username, email, password_hash, full_name, role, is_active, must_change_password FROM users WHERE username = ?',
  'SELECT id, username, email, phone, password_hash, full_name, role, is_active, must_change_password FROM users WHERE phone = ? OR username = ? OR email = ?'
);
loginRoute = loginRoute.replace('[username.trim()]', '[loginId, loginId, loginId]');
loginRoute = loginRoute.replace('must_change_password: user.must_change_password,', 'phone: user.phone || "9876543210",\n        must_change_password: user.must_change_password,');
fs.writeFileSync(loginRoutePath, loginRoute);
console.log('Updated src/app/api/auth/login/route.ts');

// 4. Update src/app/api/auth/me/route.ts
const meRoutePath = path.join(root, 'src/app/api/auth/me/route.ts');
let meRoute = fs.readFileSync(meRoutePath, 'utf8');
meRoute = meRoute.replace('username: user.username,', 'username: user.username,\n      phone: user.phone || "9876543210",');
fs.writeFileSync(meRoutePath, meRoute);
console.log('Updated src/app/api/auth/me/route.ts');

// 5. Update src/app/api/admin/users/route.ts
const adminUsersPath = path.join(root, 'src/app/api/admin/users/route.ts');
let adminUsers = fs.readFileSync(adminUsersPath, 'utf8');
adminUsers = adminUsers.replace(
  'SELECT u.id, u.username, u.email, u.full_name, u.role',
  'SELECT u.id, u.username, u.email, u.phone, u.full_name, u.role'
);
adminUsers = adminUsers.replace(
  'const { username, email, full_name, password, role } = await request.json();',
  'const { phone, username, email, full_name, password, role } = await request.json();'
);
adminUsers = adminUsers.replace(
  'const userPhone = (phone || username || "").trim();',
  ''
); // cleanup if re-run
adminUsers = adminUsers.replace(
  'if (!username || !email || !full_name || !password) {',
  'const userPhone = (phone || username || "").trim();\n    if (!userPhone || !email || !full_name || !password) {\n      return NextResponse.json({ error: "Phone number, email, full name and password are required." }, { status: 400 });\n    }'
);
adminUsers = adminUsers.replace(
  'SELECT id FROM users WHERE username = ? OR email = ?',
  'SELECT id FROM users WHERE phone = ? OR username = ? OR email = ?'
);
adminUsers = adminUsers.replace(
  '[username.trim(), email.trim()]',
  '[userPhone, userPhone, email.trim()]'
);
adminUsers = adminUsers.replace(
  'INSERT INTO users (username, email, password_hash, full_name, role, is_active, must_change_password)',
  'INSERT INTO users (username, phone, email, password_hash, full_name, role, is_active, must_change_password)'
);
adminUsers = adminUsers.replace(
  '[username.trim(), email.trim(), passwordHash, full_name.trim(), assignedRole]',
  '[userPhone, userPhone, email.trim(), passwordHash, full_name.trim(), assignedRole]'
);
fs.writeFileSync(adminUsersPath, adminUsers);
console.log('Updated src/app/api/admin/users/route.ts');

// 6. Update src/app/api/engineers/route.ts
const engRoutePath = path.join(root, 'src/app/api/engineers/route.ts');
let engRoute = fs.readFileSync(engRoutePath, 'utf8');
engRoute = engRoute.replace(
  'SELECT u.id, u.username, u.email, u.full_name',
  'SELECT u.id, u.username, u.email, u.phone, u.full_name'
);
fs.writeFileSync(engRoutePath, engRoute);
console.log('Updated src/app/api/engineers/route.ts');

// 7. Update src/services/survey-service.ts & submission-service.ts
const survServicePath = path.join(root, 'src/services/survey-service.ts');
let survService = fs.readFileSync(survServicePath, 'utf8');
survService = survService.replace(
  'const surveyorName = survey.surveyorName?.trim() || user.full_name || user.username;',
  'const surveyorName = survey.surveyorName?.trim() || user.full_name || user.username;\n  const surveyorPhone = survey.surveyorPhone?.trim() || user.phone || "";'
);
survService = survService.replace(
  'INSERT INTO surveys \n     (id, institution_name, campus_name, location, created_by, surveyor_name, status, priority, data_quality_score, feasibility_status, survey_data, updated_at)\n     VALUES (?, ?, ?, ?, ?, ?, \'DRAFT\', \'NORMAL\', ?, ?, ?, NOW())\n     ON DUPLICATE KEY UPDATE\n     institution_name = VALUES(institution_name),\n     campus_name = VALUES(campus_name),\n     location = VALUES(location),\n     surveyor_name = VALUES(surveyor_name),\n     status = \'DRAFT\',\n     survey_data = VALUES(survey_data),\n     updated_at = NOW()',
  `INSERT INTO surveys 
     (id, institution_name, campus_name, location, created_by, surveyor_name, surveyor_phone, status, priority, data_quality_score, feasibility_status, survey_data, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'DRAFT', 'NORMAL', ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
     institution_name = VALUES(institution_name),
     campus_name = VALUES(campus_name),
     location = VALUES(location),
     surveyor_name = VALUES(surveyor_name),
     surveyor_phone = VALUES(surveyor_phone),
     status = 'DRAFT',
     survey_data = VALUES(survey_data),
     updated_at = NOW()`
);
survService = survService.replace(
  '[',
  '['
);
// replace params array in saveDraftService
survService = survService.replace(
  'user.id,\n      surveyorName,\n      survey.completionPct || 0,',
  'user.id,\n      surveyorName,\n      surveyorPhone,\n      survey.completionPct || 0,'
);
fs.writeFileSync(survServicePath, survService);
console.log('Updated src/services/survey-service.ts');

const subServicePath = path.join(root, 'src/services/submission-service.ts');
let subService = fs.readFileSync(subServicePath, 'utf8');
subService = subService.replace(
  'const surveyorName = surveyRecord.survey.surveyorName?.trim() || user.full_name || user.username;',
  'const surveyorName = surveyRecord.survey.surveyorName?.trim() || user.full_name || user.username;\n  const surveyorPhone = surveyRecord.survey.surveyorPhone?.trim() || user.phone || "";'
);
subService = subService.replace(
  'INSERT INTO surveys \n       (id, institution_name, campus_name, location, created_by, surveyor_name, status, priority, data_quality_score, feasibility_status, survey_data, submitted_at, updated_at)\n       VALUES (?, ?, ?, ?, ?, ?, \'SUBMITTED\', \'NORMAL\', ?, ?, ?, NOW(), NOW())\n       ON DUPLICATE KEY UPDATE\n       institution_name = VALUES(institution_name),\n       campus_name = VALUES(campus_name),\n       location = VALUES(location),\n       surveyor_name = VALUES(surveyor_name),\n       status = \'SUBMITTED\',\n       data_quality_score = VALUES(data_quality_score),\n       feasibility_status = VALUES(feasibility_status),\n       survey_data = VALUES(survey_data),\n       submitted_at = NOW(),\n       updated_at = NOW()',
  `INSERT INTO surveys 
       (id, institution_name, campus_name, location, created_by, surveyor_name, surveyor_phone, status, priority, data_quality_score, feasibility_status, survey_data, submitted_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'SUBMITTED', 'NORMAL', ?, ?, ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE
       institution_name = VALUES(institution_name),
       campus_name = VALUES(campus_name),
       location = VALUES(location),
       surveyor_name = VALUES(surveyor_name),
       surveyor_phone = VALUES(surveyor_phone),
       status = 'SUBMITTED',
       data_quality_score = VALUES(data_quality_score),
       feasibility_status = VALUES(feasibility_status),
       survey_data = VALUES(survey_data),
       submitted_at = NOW(),
       updated_at = NOW()`
);
subService = subService.replace(
  'user.id,\n        surveyorName,\n        validation.completionScore,',
  'user.id,\n        surveyorName,\n        surveyorPhone,\n        validation.completionScore,'
);
fs.writeFileSync(subServicePath, subService);
console.log('Updated src/services/submission-service.ts');

// 8. Update src/app/api/surveys/route.ts
const surveysRoutePath = path.join(root, 'src/app/api/surveys/route.ts');
let surveysRoute = fs.readFileSync(surveysRoutePath, 'utf8');
surveysRoute = surveysRoute.replace(
  'COALESCE(s.surveyor_name, u.full_name, \'Field Surveyor\') AS surveyor_name',
  'COALESCE(s.surveyor_name, u.full_name, \'Field Surveyor\') AS surveyor_name, COALESCE(s.surveyor_phone, u.phone, \'\') AS surveyor_phone'
);
fs.writeFileSync(surveysRoutePath, surveysRoute);
console.log('Updated src/app/api/surveys/route.ts');

console.log('All backend & service files updated successfully!');
