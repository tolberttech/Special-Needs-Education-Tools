const DAY = 86400e3, WEEK = 7 * DAY;

export function classReport(db, classId, days) {
  const now = Date.now(), since = now - days * DAY;
  const learners = db.all(`
    SELECT u.id, u.name, u.grade,
      COUNT(DISTINCT CASE WHEN e.type='done' THEN e.ref END) AS lessons,
      COALESCE(SUM(e.seconds),0) AS seconds,
      COALESCE(SUM(e.correct),0) AS correct, COALESCE(SUM(e.total),0) AS total,
      (SELECT MAX(at) FROM events WHERE user_id=u.id) AS last_at
    FROM users u LEFT JOIN events e ON e.user_id=u.id AND e.at>=?
    WHERE u.class_id=? AND u.role='learner' AND u.active=1 GROUP BY u.id ORDER BY u.name COLLATE NOCASE`, since, classId);

  const weeks = Array.from({ length: Math.max(1, Math.ceil(days / 7)) }, (_, i, ) => ({ start: now - (i + 1) * WEEK, seconds: 0, lessons: 0 })).reverse();
  for (const r of db.all(`SELECT CAST((? - e.at) / ? AS INTEGER) AS ago, SUM(e.seconds) AS seconds, SUM(e.type='done') AS lessons
      FROM events e JOIN users u ON u.id=e.user_id WHERE u.class_id=? AND e.at>=? AND e.at<=? GROUP BY ago`, now, WEEK, classId, now - weeks.length * WEEK, now)) {
    const w = weeks[weeks.length - 1 - r.ago];
    if (w) { w.seconds = r.seconds; w.lessons = r.lessons; }
  }
  const tools = db.all(`SELECT e.ref AS tool, COUNT(*) AS uses, COUNT(DISTINCT e.user_id) AS learners
    FROM events e JOIN users u ON u.id=e.user_id WHERE u.class_id=? AND e.type='tool' AND e.at>=?
    GROUP BY e.ref ORDER BY uses DESC, tool LIMIT 12`, classId, since);
  const lessons = db.all(`SELECT e.ref AS id, COALESCE(l.title,'Removed lesson') AS title, COUNT(DISTINCT e.user_id) AS learners,
      SUM(e.correct) AS correct, SUM(e.total) AS total
    FROM events e JOIN users u ON u.id=e.user_id LEFT JOIN lessons l ON l.id=e.ref
    WHERE u.class_id=? AND e.type='done' AND e.at>=? GROUP BY e.ref ORDER BY learners DESC, title LIMIT 20`, classId, since);
  return { days, learners, weeks, tools, lessons };
}

export function learnerReport(db, userId) {
  return {
    lessons: db.all(`SELECT e.ref AS id, COALESCE(l.title,'Removed lesson') AS title, COUNT(*) AS times, MAX(e.at) AS last_at,
        MAX(CASE WHEN e.total>0 THEN 100*e.correct/e.total END) AS best, SUM(e.seconds) AS seconds
      FROM events e LEFT JOIN lessons l ON l.id=e.ref WHERE e.user_id=? AND e.type='done' GROUP BY e.ref ORDER BY last_at DESC`, userId),
    tools: db.all(`SELECT ref AS tool, COUNT(*) AS uses FROM events WHERE user_id=? AND type='tool' GROUP BY ref ORDER BY uses DESC`, userId),
  };
}

// Administrators see totals only, never a learner's name or results.
export function adminReport(db, days) {
  const since = Date.now() - days * DAY;
  return {
    days,
    schools: db.all(`
      SELECT s.id, s.name, s.county,
        (SELECT COUNT(*) FROM users WHERE school_id=s.id AND role='teacher' AND active=1) AS teachers,
        (SELECT COUNT(*) FROM users WHERE school_id=s.id AND role='learner' AND active=1) AS learners,
        (SELECT COUNT(DISTINCT e.user_id) FROM events e JOIN users u ON u.id=e.user_id WHERE u.school_id=s.id AND u.role='learner' AND e.at>=?1) AS active,
        (SELECT COUNT(*) FROM events e JOIN users u ON u.id=e.user_id WHERE u.school_id=s.id AND u.role='learner' AND e.type='done' AND e.at>=?1) AS done,
        (SELECT COUNT(*) FROM lessons WHERE school_id=s.id AND status='published') AS lessons
      FROM schools s ORDER BY s.name COLLATE NOCASE`, since),
    tools: db.all(`SELECT e.ref AS tool, COUNT(*) AS uses FROM events e JOIN users u ON u.id=e.user_id
      WHERE u.role='learner' AND e.type='tool' AND e.at>=? GROUP BY e.ref ORDER BY uses DESC, tool LIMIT 12`, since),
  };
}

// Leading = + - @ would run as a formula when the file is opened in a spreadsheet.
const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const reportCsv = (r) => '\ufeff' + [
  ['Learner', 'Grade', `Lessons finished (last ${r.days} days)`, 'Minutes', 'Answers right', 'Answers given', 'Last active'],
  ...r.learners.map((l) => [l.name, l.grade, l.lessons, Math.round(l.seconds / 60), l.correct, l.total,
    l.last_at ? new Date(l.last_at).toISOString().slice(0, 10) : '']),
].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
