import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getStudentSemesters } from '../api';

export default function StudentSemesters() {
  const { id } = useParams();
  const [semesters, setSemesters] = useState([]);

  useEffect(() => {
    getStudentSemesters(id).then(res => setSemesters(res.data.semesters));
  }, [id]);

  return (
    <div>
      <h2>Semester Details for {id}</h2>
      {semesters.map(s => (
        <div key={s.semester}>
          <h3>Semester {s.semester}</h3>
          <ul>
            {s.courses.map(c => (
              <li key={c.code}>
                {c.code} - {c.title} - {c.credit} credits - {c.passed ? 'Passed' : 'Not Passed'} - Category: {c.category}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
