import { useEffect, useState } from 'react';
import { getStudents } from '../api';
import { Link } from 'react-router-dom';

export default function StudentList() {
  const [students, setStudents] = useState([]);

  useEffect(() => {
    getStudents().then(res => setStudents(res.data));
  }, []);

  return (
    <div>
      <h2>All Students</h2>
      <ul>
        {students.map(s => (
          <li key={s.studentId}>
            {s.studentId} - {s.name} - Semester: {s.semester} - Credits: {s.earnedCredits}
            {' | '}
            <Link to={`/student/${s.studentId}/semesters`}>Semesters</Link>
            {' | '}
            <Link to={`/student/${s.studentId}/credits`}>Credits</Link>
            {' | '}
            <Link to={`/student/${s.studentId}/ledger`}>Ledger</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
