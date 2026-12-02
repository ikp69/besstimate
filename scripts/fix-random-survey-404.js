const fs = require('path');
const fsExtra = require('fs');
const mysql = require('mysql2/promise');

// Load .env.local
const envPath = fs.join(__dirname, '../.env.local');
if (fsExtra.existsSync(envPath)) {
  const envFile = fsExtra.readFileSync(envPath, 'utf8');
  envFile.split('\n').forEach(line => {
    const parts = line.split('=');
    const k = parts[0];
    const v = parts.slice(1).join('=');
    if (k && v) process.env[k.trim()] = v.trim();
  });
}

async function runFix() {
  // 1. Purge all current surveys from MySQL database
  try {
    const conn = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
    });

    console.log('Connected to MySQL...');
    await conn.query("DELETE FROM survey_assignments");
    await conn.query("DELETE FROM surveys");
    await conn.end();
    console.log('Purged all survey records from MySQL database!');
  } catch (err) {
    console.error('MySQL purge error:', err);
  }

  // 2. Update src/lib/survey-context.tsx
  const ctxPath = fs.join(__dirname, '../src/lib/survey-context.tsx');
  let ctxCode = fsExtra.readFileSync(ctxPath, 'utf8');

  // Replace getSurvey to NOT fabricate fake records for non-existent survey IDs
  const oldGetSurvey = `  const getSurvey = (id: string): SurveyRecord => {
    if (surveys[id]) return surveys[id];
    return createEmptySurveyRecord(id);
  };`;

  const newGetSurvey = `  const getSurvey = (id: string): SurveyRecord | null => {
    if (surveys[id]) return surveys[id];
    return null;
  };`;

  ctxCode = ctxCode.replace(oldGetSurvey, newGetSurvey);

  // Replace hasSurvey to strictly verify existence
  const oldHasSurvey = `  const hasSurvey = (id: string): boolean => {
    return !!surveys[id];
  };`;

  const newHasSurvey = `  const hasSurvey = (id: string): boolean => {
    const rec = surveys[id];
    return !!(rec && rec.survey && rec.survey.id);
  };`;

  ctxCode = ctxCode.replace(oldHasSurvey, newHasSurvey);

  fsExtra.writeFileSync(ctxPath, ctxCode);
  console.log('Updated src/lib/survey-context.tsx getSurvey/hasSurvey logic!');

  // 3. Update src/app/survey/[id]/layout.tsx to enforce 404 guard
  const layoutPath = fs.join(__dirname, '../src/app/survey/[id]/layout.tsx');
  let layoutCode = fsExtra.readFileSync(layoutPath, 'utf8');

  // Replace initial state and useEffect in SurveyLayout
  const oldInitState = `  const [record, setRecord] = useState(getSurvey(surveyId));
  const [loadingRecord, setLoadingRecord] = useState(false);`;

  const newInitState = `  const [record, setRecord] = useState<any>(getSurvey(surveyId));
  const [loadingRecord, setLoadingRecord] = useState(true);
  const [notFound, setNotFound] = useState(false);`;

  layoutCode = layoutCode.replace(oldInitState, newInitState);

  const oldSyncEffect = `  // Sync survey record when surveys map or surveyId changes
  useEffect(() => {
    if (hasSurvey(surveyId)) {
      setRecord(getSurvey(surveyId));
    } else {
      setLoadingRecord(true);
      loadSurvey(surveyId)
        .then((loaded) => {
          if (loaded) setRecord(loaded);
        })
        .finally(() => setLoadingRecord(false));
    }
  }, [surveyId, surveys, hasSurvey, getSurvey, loadSurvey]);`;

  const newSyncEffect = `  // Sync survey record with database as single source of truth
  useEffect(() => {
    if (!surveyId || surveyId === "new") {
      setNotFound(true);
      setLoadingRecord(false);
      return;
    }

    if (hasSurvey(surveyId)) {
      const existing = getSurvey(surveyId);
      if (existing) {
        setRecord(existing);
        setNotFound(false);
        setLoadingRecord(false);
        return;
      }
    }

    setLoadingRecord(true);
    fetch(\`/api/surveys/\${surveyId}\`)
      .then((r) => {
        if (r.status === 404) {
          setNotFound(true);
          return null;
        }
        return r.json();
      })
      .then((d) => {
        if (d && d.survey_record) {
          setRecord(d.survey_record);
          setNotFound(false);
        } else {
          setNotFound(true);
        }
      })
      .catch(() => {
        const local = getSurvey(surveyId);
        if (local) {
          setRecord(local);
          setNotFound(false);
        } else {
          setNotFound(true);
        }
      })
      .finally(() => setLoadingRecord(false));
  }, [surveyId, surveys]);`;

  layoutCode = layoutCode.replace(oldSyncEffect, newSyncEffect);

  // Replace 404 Guard condition
  const old404Guard = `  // 404 Guard: only if mounted and definitely not found in state or server
  if (isMounted && !loadingRecord && !hasSurvey(surveyId) && !record?.survey?.id) {`;

  const new404Guard = `  // 404 Guard: Enforce database check — if survey does not exist in DB or state, render 404
  if (isMounted && !loadingRecord && (notFound || !record || !record.survey || !record.survey.id)) {`;

  layoutCode = layoutCode.replace(old404Guard, new404Guard);

  fsExtra.writeFileSync(layoutPath, layoutCode);
  console.log('Updated src/app/survey/[id]/layout.tsx 404 guard!');
}

runFix().catch(console.error);
