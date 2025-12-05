// server.js
// Credit service — semester-per-document model with simple JWT auth.
// Run: MONGO_URI=mongodb://localhost:27017/creditsys node server.js

const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json());

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/creditsys';
mongoose.set('strictQuery', false);

// JWT secret (set in env for production)
const JWT_SECRET = process.env.JWT_SECRET || 'dev_jwt_secret';
const JWT_EXPIRES = process.env.JWT_EXPIRES || '4h';

// ---------- SCHEMAS ----------

// Course (used inside StudentSemester.courses)
const CourseSubSchema = new mongoose.Schema({
  code: { type: String, required: true },
  title: String,
  credit: { type: Number, required: true },
  category: { type: String, required: true },
  grade: String,
  passed: { type: Boolean, default: false },
  flags: { nptel: Boolean, industry: Boolean, internship: Boolean }
}, { _id: false });

// Student model: only basic student-level data here
const StudentSchema = new mongoose.Schema({
  studentId: { type: String, required: true, unique: true, index: true },
  name: String,
  batch: Number,
  semester: Number, // current semester number (e.g., 3 means currently in semester 3)
  earnedCredits: { type: Number, default: 0 } // computed value
}, {
  timestamps: true,
  toJSON: {
    transform: function (doc, ret) {
      delete ret._id;
      delete ret.__v;
      delete ret.createdAt;
      delete ret.updatedAt;
      return ret;
    }
  }
});
const Student = mongoose.model('Student', StudentSchema);

// StudentSemester: one document per student per semester
const StudentSemesterSchema = new mongoose.Schema({
  studentId: { type: String, required: true, index: true },
  semester: { type: Number, required: true, index: true },
  courses: { type: [CourseSubSchema], default: [] }, // array of courses for that semester
  createdAt: { type: Date, default: Date.now },
  updatedAt: Date
}, {
  // ensure unique per student-semester
  // we add index below as mongoose option for older versions
});
StudentSemesterSchema.index({ studentId: 1, semester: 1 }, { unique: true });
const StudentSemester = mongoose.model('StudentSemester', StudentSemesterSchema);

// Credit ledger (audit trail)
const CreditLedgerSchema = new mongoose.Schema({
  studentId: { type: String, index: true },
  courseCode: String,
  credits: Number,
  category: String,
  reason: String, // e.g., 'semester_passed'
  appliedAt: { type: Date, default: Date.now },
  meta: { type: mongoose.Schema.Types.Mixed, default: {} }
});
const CreditLedger = mongoose.model('CreditLedger', CreditLedgerSchema);

// Simple User model for authentication
const UserSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, index: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['staff', 'student'], required: true },
  studentId: { type: String } // set for student users to map to Student doc
}, {
  timestamps: true,
  toJSON: {
    transform: function (doc, ret) {
      delete ret._id;
      delete ret.__v;
      delete ret.passwordHash;
      delete ret.createdAt;
      delete ret.updatedAt;
      return ret;
    }
  }
});
UserSchema.methods.verifyPassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};
const User = mongoose.model('User', UserSchema);

// ---------- HELPERS (credits and ledger) ----------

async function recomputeTotalCreditsFromSemesters(studentId, options = {}) {
  const includeCurrent = !!options.includeCurrent;

  const student = await Student.findOne({ studentId });
  if (!student) return null;

  // Start bucket map
  const categoryTotals = {
    FOUNDATIONAL_HSS: 0,
    FOUNDATIONAL_BASIC: 0,
    FOUNDATIONAL_ENG: 0,
    PROFESSIONAL_CORE: 0,
    ELECTIVE: 0,
    PROJECT: 0,
    MANDATORY: 0,
    INDUSTRY: 0,
    NPTEL: 0,
    INTERNSHIP: 0
  };

  // Build semester filter
  const semThreshold = student.semester || 0;
  const maxSem = includeCurrent ? semThreshold : semThreshold - 1;

  // Fetch semester documents up to maxSem (inclusive)
  const semDocs = await StudentSemester.find({
    studentId,
    semester: { $lte: maxSem }
  }).lean();

  for (const semDoc of semDocs) {
    for (const course of (semDoc.courses || [])) {
      if (!course.passed) continue; // only passed courses count
      const cat = course.category || 'ELECTIVE';
      // handle flagged course types
      if (course.flags && course.flags.nptel) {
        categoryTotals.NPTEL = (categoryTotals.NPTEL || 0) + (course.credit || 0);
      } else if (course.flags && course.flags.industry) {
        categoryTotals.INDUSTRY = (categoryTotals.INDUSTRY || 0) + (course.credit || 0);
      } else if (course.flags && course.flags.internship) {
        categoryTotals.INTERNSHIP = (categoryTotals.INTERNSHIP || 0) + (course.credit || 0);
      } else {
        // normal bucket
        categoryTotals[cat] = (categoryTotals[cat] || 0) + (course.credit || 0);
      }
    }
  }

  // compute earnedCredits with caps
  const normalBuckets = [
    'FOUNDATIONAL_HSS', 'FOUNDATIONAL_BASIC', 'FOUNDATIONAL_ENG',
    'PROFESSIONAL_CORE', 'ELECTIVE', 'PROJECT', 'MANDATORY'
  ];
  let total = 0;
  for (const b of normalBuckets) total += (categoryTotals[b] || 0);

  total += Math.min(3, (categoryTotals.NPTEL || 0));
  total += Math.min(3, (categoryTotals.INDUSTRY || 0));
  total += Math.min(3, (categoryTotals.INTERNSHIP || 0));

  student.earnedCredits = total;
  await student.save();

  return { earnedCredits: total, categoryTotals, includedUpToSemester: maxSem };
}

async function applySemesterResults(studentId, semester, courses = []) {
  if (!studentId) throw new Error('studentId required');
  if (typeof semester !== 'number') throw new Error('semester must be a number');

  const student = await Student.findOne({ studentId });
  if (!student) throw new Error('Student not found: ' + studentId);

  // Upsert semester doc
  const now = new Date();
  await StudentSemester.updateOne(
    { studentId, semester },
    { $set: { studentId, semester, courses, updatedAt: now, createdAt: now } },
    { upsert: true }
  );

  // Create ledger entries (idempotent check).
  for (const c of courses) {
    if (!c.passed) continue;

    const exists = await CreditLedger.findOne({
      studentId,
      courseCode: c.code,
      'meta.semester': semester,
      reason: 'semester_passed'
    });

    const ledgerPayload = {
      studentId,
      courseCode: c.code,
      credits: c.credit || 0,
      category: c.category || 'ELECTIVE',
      reason: 'semester_passed',
      meta: {
        semester,
        flags: c.flags || {}
      }
    };

    if (!exists) {
      if (c.flags && c.flags.nptel) ledgerPayload.category = 'NPTEL';
      else if (c.flags && c.flags.industry) ledgerPayload.category = 'INDUSTRY';
      else if (c.flags && c.flags.internship) ledgerPayload.category = 'INTERNSHIP';

      await CreditLedger.create(ledgerPayload);
    } else {
      if (exists.credits !== (c.credit || 0) || JSON.stringify(exists.meta.flags || {}) !== JSON.stringify(c.flags || {})) {
        exists.credits = c.credit || 0;
        exists.meta.flags = c.flags || {};
        exists.appliedAt = new Date();
        await exists.save();
      }
    }
  }

  // After applying semester results, recompute earned credits
  await recomputeTotalCreditsFromSemesters(studentId);
  return { studentId, semester, appliedCount: courses.length };
}

// ---------- AUTH MIDDLEWARE ----------

function auth(requiredRole) {
  return function (req, res, next) {
    const header = req.headers.authorization;
    if (!header) return res.status(401).json({ message: 'No token provided' });
    const parts = header.split(' ');
    if (parts.length !== 2) return res.status(401).json({ message: 'Invalid Authorization header' });
    const token = parts[1];
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      req.user = payload; // { userId, role, studentId, iat, exp }
      if (requiredRole && payload.role !== requiredRole) {
        return res.status(403).json({ message: 'Forbidden: insufficient role' });
      }
      next();
    } catch (err) {
      return res.status(401).json({ message: 'Invalid token' });
    }
  };
}

// ---------- API ROUTES ----------

app.get('/api/health', (req, res) => res.json({ ok: true }));

// DB check endpoint
app.get('/api/admin/db-check', async (req, res) => {
  try {
    const admin = mongoose.connection.db.admin();
    const ping = await admin.ping();
    res.json({ ok: true, ping, state: mongoose.connection.readyState, uri: MONGO_URI });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Auth: login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ message: 'username and password required' });

    const user = await User.findOne({ username });
    if (!user) return res.status(401).json({ message: 'Invalid credentials' });

    const ok = await user.verifyPassword(password);
    if (!ok) return res.status(401).json({ message: 'Invalid credentials' });

    const token = jwt.sign({
      userId: user._id.toString(),
      role: user.role,
      studentId: user.studentId || null,
      username: user.username
    }, JWT_SECRET, { expiresIn: JWT_EXPIRES });

    res.json({ token, role: user.role, studentId: user.studentId });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Who am I
app.get('/api/me', auth(), async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'No user' });
    // Return minimal user info
    const user = await User.findById(req.user.userId).lean();
    if (!user) return res.status(404).json({ message: 'User not found' });

    // If student, include student record
    if (user.role === 'student' && user.studentId) {
      const student = await Student.findOne({ studentId: user.studentId }).lean();
      return res.json({ user, student });
    }
    return res.json({ user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Create or update a student record (staff only)
app.post('/api/student', auth('staff'), async (req, res) => {
  try {
    const { studentId, name, batch, semester } = req.body;
    if (!studentId) return res.status(400).json({ error: 'studentId required' });

    const up = { studentId, name, batch, semester: semester || 0 };
    const student = await Student.findOneAndUpdate({ studentId }, up, { upsert: true, new: true, setDefaultsOnInsert: true });
    res.json({ ok: true, student });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get student's semester-wise data (ordered) (protected: staff OR the student)
app.get('/api/student/:id/semesters', auth(), async (req, res) => {
  try {
    const studentId = req.params.id;
    // If requester is a student, verify they can only access their own data
    if (req.user.role === 'student' && req.user.studentId !== studentId) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    const sems = await StudentSemester.find({ studentId }).sort({ semester: 1 }).lean();
    res.json({ studentId, semesters: sems });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get credits summary for student (recompute on the fly) (protected)
app.get('/api/student/:id/credits', auth(), async (req, res) => {
  try {
    const studentId = req.params.id;
    if (req.user.role === 'student' && req.user.studentId !== studentId) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    const includeCurrent = req.query.includeCurrent === 'true';
    const student = await Student.findOne({ studentId }).lean();
    if (!student) return res.status(404).json({ error: 'not found' });

    const result = await recomputeTotalCreditsFromSemesters(studentId, { includeCurrent });
    res.json({ studentId, name: student.name, semester: student.semester, includeCurrent, credits: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// apply semester results (staff only)
app.post('/api/results/semester', auth('staff'), async (req, res) => {
  try {
    const { studentId, semester, courses } = req.body;
    if (!studentId || typeof semester !== 'number' || !Array.isArray(courses)) {
      return res.status(400).json({ error: 'expected studentId, semester (number), courses (array)' });
    }
    const out = await applySemesterResults(studentId, semester, courses);
    res.json({ ok: true, applied: out });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// bulk semester upload (staff only)
app.post('/api/results/bulk-semesters', auth('staff'), async (req, res) => {
  try {
    const { records } = req.body;
    if (!Array.isArray(records)) return res.status(400).json({ error: 'records array expected' });

    const processed = [];
    for (const r of records) {
      try {
        await applySemesterResults(r.studentId, r.semester, r.courses || []);
        processed.push({ studentId: r.studentId, semester: r.semester, status: 'ok' });
      } catch (err) {
        processed.push({ studentId: r.studentId, semester: r.semester, status: 'error', error: err.message });
      }
    }
    res.json({ ok: true, processed });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Fetch ledger entries for audit (staff OR the student themself)
app.get('/api/ledgers/:studentId', auth(), async (req, res) => {
  try {
    const sid = req.params.studentId;
    if (req.user.role === 'student' && req.user.studentId !== sid) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    const list = await CreditLedger.find({ studentId: sid }).sort({ appliedAt: -1 }).lean();
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin recompute for everyone (staff only)
app.post('/api/admin/recompute-all', auth('staff'), async (req, res) => {
  try {
    const includeCurrent = req.query.includeCurrent === 'true';
    const students = await Student.find().lean();
    const results = [];
    for (const st of students) {
      const r = await recomputeTotalCreditsFromSemesters(st.studentId, { includeCurrent });
      results.push({ studentId: st.studentId, semester: st.semester, earnedCredits: r.earnedCredits });
    }
    res.json({ recomputed: results, includeCurrent });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SEED (semester-aligned) — uses applySemesterResults
app.post('/api/admin/seed-demo', auth('staff'), async (req, res) => {
  try {
    // create two students
    const demoStudents = [
      { studentId: 'S1001', name: 'Ram', batch: 2023, semester: 3 },
      { studentId: 'S1002', name: 'Priya', batch: 2024, semester: 2 }
    ];
    for (const s of demoStudents) {
      await Student.updateOne({ studentId: s.studentId }, s, { upsert: true });
    }

    // demoRecords as before...
    const demoRecords = [
      // Ram: semesters 1,2,3 ...
      { studentId: 'S1001', semester: 1, courses: [
          { code: 'CB101', title: 'Maths I', credit: 4, category: 'FOUNDATIONAL_BASIC', grade: 'A', passed: true },
          { code: 'CB102', title: 'Physics I', credit: 4, category: 'FOUNDATIONAL_BASIC', grade: 'B', passed: true },
          { code: 'CB103', title: 'Chem I', credit: 3, category: 'FOUNDATIONAL_BASIC', grade: 'A', passed: true },
          { code: 'CB104', title: 'HSS I', credit: 2, category: 'FOUNDATIONAL_HSS', grade: 'A', passed: true },
          { code: 'CB105', title: 'Programming I', credit: 4, category: 'PROFESSIONAL_CORE', grade: 'A', passed: true }
        ]
      },
      { studentId: 'S1001', semester: 2, courses: [
          { code: 'CB201', title: 'Data Structures', credit: 4, category: 'PROFESSIONAL_CORE', grade: 'A', passed: true },
          { code: 'CB202', title: 'Discrete Math', credit: 3, category: 'FOUNDATIONAL_BASIC', grade: 'B', passed: true },
          { code: 'CB203', title: 'Signals', credit: 3, category: 'PROFESSIONAL_CORE', grade: 'A', passed: true },
          { code: 'CB204', title: 'HSS II', credit: 2, category: 'FOUNDATIONAL_HSS', grade: 'A', passed: true },
          { code: 'CB205', title: 'NPTEL Course', credit: 2, category: 'ELECTIVE', grade: 'A', passed: true, flags: { nptel: true } }
        ]
      },
      { studentId: 'S1001', semester: 3, courses: [
          { code: 'CB301', title: 'Algorithms', credit: 4, category: 'PROFESSIONAL_CORE', grade: 'A', passed: true },
          { code: 'CB302', title: 'OS', credit: 4, category: 'PROFESSIONAL_CORE', grade: 'B', passed: true },
          { code: 'CB303', title: 'DBMS', credit: 3, category: 'PROFESSIONAL_CORE', grade: 'A', passed: true },
          { code: 'CB304', title: 'Mini Project', credit: 2, category: 'PROJECT', grade: 'A', passed: false },
          { code: 'CB305', title: 'Internship', credit: 2, category: 'INTERNSHIP', grade: 'A', passed: true, flags: { internship: true } }
        ]
      },

      // Priya: semesters 1,2
      { studentId: 'S1002', semester: 1, courses: [
          { code: 'PH101', title: 'Physics I', credit: 3, category: 'FOUNDATIONAL_BASIC', grade: 'A', passed: true },
          { code: 'MA101', title: 'Math I', credit: 4, category: 'FOUNDATIONAL_BASIC', grade: 'B', passed: true },
          { code: 'HS101', title: 'Ethics', credit: 2, category: 'FOUNDATIONAL_HSS', grade: 'A', passed: true },
          { code: 'CS101', title: 'Programming', credit: 4, category: 'PROFESSIONAL_CORE', grade: 'A', passed: true },
          { code: 'EL101', title: 'Elective I', credit: 2, category: 'ELECTIVE', grade: 'A', passed: true }
        ]
      },
      { studentId: 'S1002', semester: 2, courses: [
          { code: 'PH201', title: 'Physics II', credit: 3, category: 'FOUNDATIONAL_BASIC', grade: 'A', passed: true },
          { code: 'MA201', title: 'Math II', credit: 3, category: 'FOUNDATIONAL_BASIC', grade: 'B', passed: true },
          { code: 'HS201', title: 'HSS II', credit: 2, category: 'FOUNDATIONAL_HSS', grade: 'A', passed: true },
          { code: 'CS201', title: 'Data Structures', credit: 4, category: 'PROFESSIONAL_CORE', grade: 'A', passed: true },
          { code: 'IN201', title: 'Industry Course', credit: 2, category: 'INDUSTRY', grade: 'A', passed: true, flags: { industry: true } }
        ]
      }
    ];

    const processed = [];
    for (const rec of demoRecords) {
      await applySemesterResults(rec.studentId, rec.semester, rec.courses);
      processed.push({ studentId: rec.studentId, semester: rec.semester });
    }

    const studentsNow = await Student.find().lean();
    res.json({ seeded: true, processed, students: studentsNow });
  } catch (err) {
    console.error('Seed error', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Create demo users (call this once; staff-only protected endpoint can be removed after first use)
app.post('/api/admin/create-demo-users', async (req, res) => {
  try {
    // for simplicity allow running this without auth during dev; in prod protect it.
    // If you want, change to auth('staff') to restrict.
    const users = [
      { username: 'admin', password: 'adminpass', role: 'staff' },
      { username: 's1001', password: 'student1', role: 'student', studentId: 'S1001' },
      { username: 's1002', password: 'student2', role: 'student', studentId: 'S1002' }
    ];

    const created = [];
    for (const u of users) {
      const existing = await User.findOne({ username: u.username });
      if (existing) { created.push({ username: u.username, status: 'exists' }); continue; }
      const hash = await bcrypt.hash(u.password, 10);
      await User.create({ username: u.username, passwordHash: hash, role: u.role, studentId: u.studentId || null });
      created.push({ username: u.username, status: 'created' });
    }
    res.json({ ok: true, created });
  } catch (err) {
    console.error('create-demo-users error', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Get all students (staff only)
app.get('/api/students', auth('staff'), async (req, res) => {
  try {
    const students = await Student.find().lean();
    res.json(students);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Fetch ledger entries for audit (staff OR the student themself)
app.get('/api/ledgers/:studentId', auth(), async (req, res) => {
  try {
    const sid = req.params.studentId;
    if (req.user.role === 'student' && req.user.studentId !== sid) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    const list = await CreditLedger.find({ studentId: sid }).sort({ appliedAt: -1 }).lean();
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- START ----------

(async function start() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB', MONGO_URI);
    const PORT = process.env.PORT || 4000;
    app.listen(PORT, () => console.log('Credit service running on port', PORT));
  } catch (err) {
    console.error('Startup error', err);
    process.exit(1);
  }
})();
