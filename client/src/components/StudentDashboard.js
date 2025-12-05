// client/src/components/StudentDashboard.js
import React, { useEffect, useState } from 'react';
import { me, getStudentSemesters, getStudentCredits } from '../api';

export default function StudentDashboard({ studentIdProp }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null); // user from /me
  const [student, setStudent] = useState(null); // student record (if returned by /me)
  const [semesters, setSemesters] = useState([]);
  const [creditsSummary, setCreditsSummary] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);

      try {
        // Determine studentId to use:
        let studentId = studentIdProp || null;

        // If no studentIdProp provided, call /api/me (requires logged-in user)
        if (!studentId) {
          const who = await me();               // axios response
          const whoData = who.data || who;     // support both shapes
          setUser(whoData.user || null);
          setStudent(whoData.student || null);
          studentId = (whoData.student && whoData.student.studentId) || (whoData.user && whoData.user.studentId) || null;
        }

        if (!studentId) {
          throw new Error('studentId not available (are you logged in as a student?)');
        }

        // Fetch semester documents
        const semRes = await getStudentSemesters(studentId);
        // server returns { studentId, semesters: [...] } so prefer semRes.data.semesters
        const sems = (semRes && semRes.data && semRes.data.semesters) ? semRes.data.semesters : (semRes.data || []);
        setSemesters(sems);

        // Fetch credits summary
        const credRes = await getStudentCredits(studentId);
        // server returns { studentId, name, semester, includeCurrent, credits: {...} }
        const creditsData = credRes && credRes.data && (credRes.data.credits || credRes.data);
        setCreditsSummary(creditsData);

        // If we didn't get a student record earlier, create a minimal one from credits response
        if (!student && credRes && credRes.data) {
          setStudent({
            studentId: credRes.data.studentId,
            name: credRes.data.name || '',
            semester: credRes.data.semester ?? null,
            earnedCredits: creditsData ? creditsData.earnedCredits : undefined
          });
        }
      } catch (err) {
        console.error('StudentDashboard load error', err);
        const msg = err?.response?.data?.message || err?.message || 'Failed to load dashboard';
        setError(msg);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [studentIdProp]);

  if (loading) return <div style={{ padding: 20 }}>Loading your dashboard...</div>;
  if (error) return <div style={{ padding: 20, color: 'red' }}>Error: {error}</div>;

  return (
    <div style={{ padding: 20 }}>
      <h1>{student?.name || user?.username || 'Student'} — Dashboard</h1>
      <p><strong>Register No:</strong> {student?.studentId || user?.studentId}</p>
      <p><strong>Current Semester:</strong> {student?.semester ?? 'N/A'}</p>

      <hr />

      <h2>Credits Earned</h2>
      {creditsSummary ? (
        <div>
          <p><strong>Total Earned Credits:</strong> {creditsSummary.earnedCredits ?? '0'}</p>

          <h4>Breakdown by category</h4>
          {creditsSummary.categoryTotals ? (
            <ul>
              {Object.entries(creditsSummary.categoryTotals).map(([cat, val]) => (
                <li key={cat}>{cat}: {val}</li>
              ))}
            </ul>
          ) : <p>No breakdown available</p>}
        </div>
      ) : (
        <p>No credit data available.</p>
      )}

      <hr />

      <h2>Semesters</h2>
      {semesters.length === 0 ? (
        <p>No semester records found.</p>
      ) : (
        <div>
          {semesters.map(s => (
            <div key={`${s.studentId || student?.studentId}-${s.semester}`} style={{ border: '1px solid #ddd', padding: 10, marginBottom: 8 }}>
              <strong>Semester {s.semester}</strong>
              <ul>
                {(s.courses || []).map(c => (
                  <li key={c.code}>
                    {c.code} — {c.title} — {c.credit} credits — {c.passed ? 'Passed' : 'Not passed'}{' '}
                    {c.flags?.nptel ? '(NPTEL)' : ''}{c.flags?.industry ? '(Industry)' : ''}{c.flags?.internship ? '(Internship)' : ''}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
