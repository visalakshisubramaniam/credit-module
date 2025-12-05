import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getLedgerEntries } from '../api';

export default function LedgerEntries() {
  const { id } = useParams();
  const [entries, setEntries] = useState([]);

  useEffect(() => {
    getLedgerEntries(id).then(res => setEntries(res.data));
  }, [id]);

  return (
    <div>
      <h2>Ledger Entries for {id}</h2>
      <ul>
        {entries.map((e, i) => (
          <li key={i}>
            {e.courseCode} - {e.credits} credits - {e.category} - {e.reason} - {new Date(e.appliedAt).toLocaleString()}
          </li>
        ))}
      </ul>
    </div>
  );
}
