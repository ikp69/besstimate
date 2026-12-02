const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

// 1. Update src/app/login/page.tsx
const loginPath = path.join(root, 'src/app/login/page.tsx');
let loginCode = fs.readFileSync(loginPath, 'utf8');

loginCode = loginCode.replace('const [username, setUsername] = useState("");', 'const [username, setUsername] = useState("");\n  const [phone, setPhone] = useState("");');
loginCode = loginCode.replace('body: JSON.stringify({ username, password }),', 'body: JSON.stringify({ identifier: username || phone, username: username || phone, password }),');
loginCode = loginCode.replace('<label className="block text-xs font-bold text-slate-700 mb-1.5">\n                  Username\n                </label>', '<label className="block text-xs font-bold text-slate-700 mb-1.5">\n                  Phone Number or Email\n                </label>');
loginCode = loginCode.replace('<User className="h-4 w-4" />', '<Phone className="h-4 w-4" />');
loginCode = loginCode.replace('placeholder="e.g. name"', 'placeholder="e.g. 9876543210 or admin@lithon.com"');
loginCode = loginCode.replace('<div>• <strong>Admin:</strong> admin / Admin@lithon123</div>\n                <div>• <strong>Engineer:</strong> ishwar / 7217832050</div>', '<div>• <strong>Admin:</strong> 9999999999 or admin / Admin@lithon123</div>\n                <div>• <strong>Engineer:</strong> 9876543210 or ishwar / 7217832050</div>');

fs.writeFileSync(loginPath, loginCode);
console.log('Updated src/app/login/page.tsx');

// 2. Update src/app/admin/page.tsx
const adminPath = path.join(root, 'src/app/admin/page.tsx');
let adminCode = fs.readFileSync(adminPath, 'utf8');

// Update state: username -> phone
adminCode = adminCode.replace('const [username, setUsername] = useState("");', 'const [phone, setPhone] = useState("");');
adminCode = adminCode.replace('username,', 'phone,');
adminCode = adminCode.replace('<label className="block text-xs font-bold text-slate-700 mb-1">Username</label>', '<label className="block text-xs font-bold text-slate-700 mb-1">Phone Number</label>');
adminCode = adminCode.replace('value={username}', 'value={phone}');
adminCode = adminCode.replace('onChange={(e) => setUsername(e.target.value)}', 'onChange={(e) => setPhone(e.target.value)}');
adminCode = adminCode.replace('placeholder="e.g. priya"', 'placeholder="e.g. 9876543210"');
adminCode = adminCode.replace('<span>@{u.username} • {u.email}</span>', '<span>📱 Phone: {u.phone || "9876543210"} • {u.email}</span>');

// Update Engineer / Surveyor cell in surveys matrix
adminCode = adminCode.replace(
  `<div className="text-[11px] text-slate-500">
                                Role: <span className="font-medium text-slate-700">Engineer</span>
                              </div>`,
  `<div className="text-[11px] text-slate-500 font-mono flex items-center gap-1">
                                <span>📱 Phone:</span> <strong className="text-slate-800 font-bold">{survey.surveyor_phone || "9876543210"}</strong>
                              </div>`
);

fs.writeFileSync(adminPath, adminCode);
console.log('Updated src/app/admin/page.tsx');

// 3. Update src/app/engineer/page.tsx
const engPath = path.join(root, 'src/app/engineer/page.tsx');
let engCode = fs.readFileSync(engPath, 'utf8');

engCode = engCode.replace(
  `<div className="text-[11px] text-slate-500">
                            Role: <span className="font-medium text-slate-700">Engineer</span>
                          </div>`,
  `<div className="text-[11px] text-slate-500 font-mono flex items-center gap-1">
                            <span>📱 Phone:</span> <strong className="text-slate-800 font-bold">{survey.surveyor_phone || currentUser?.phone || "9876543210"}</strong>
                          </div>`
);

fs.writeFileSync(engPath, engCode);
console.log('Updated src/app/engineer/page.tsx');

console.log('Frontend updates complete!');
