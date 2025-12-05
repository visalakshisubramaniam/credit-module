import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getStudentCredits } from '../api';

export default function StudentCredits() {
  const { id } = useParams();
  const [credits, setCredits] = useState(null);

  useEffect(() => {
    getStudentCredits(id).then(res => setCredits(res.data.credits));
  }, [id]);

  if (!credits) return <p>Loading...</p>;

  return (
    <div>
      <h2>Credits Summary for {id}</h2>
      <p>Total Earned Credits: {credits.earnedCredits}</p>
      <h3>Category Breakdown</h3>
      <ul>
        {Object.entries(credits.categoryTotals).map(([cat, val]) => (
          <li key={cat}>{cat}: {val}</li>
        ))}
      </ul>
    </div>
  );
}
