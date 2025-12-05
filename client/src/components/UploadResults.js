import { useState } from 'react';
import { uploadSemesterResults } from '../api';

export default function UploadResults() {
  const [form, setForm] = useState({ studentId: '', semester: 0, courses: [] });
  const [message, setMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await uploadSemesterResults(form);
      setMessage('Semester results uploaded successfully!');
    } catch (err) {
      setMessage('Error: ' + err.message);
    }
  };

  return (
    <div>
      <h2>Upload Semester Results</h2>
      <form onSubmit={handleSubmit}>
        <input placeholder="Student ID" value={form.studentId} onChange={e => setForm({...form, studentId: e.target.value})} required />
        <input placeholder="Semester" type="number" value={form.semester} onChange={e => setForm({...form, semester: Number(e.target.value)})} required />
        {/* For simplicity, courses can be added via JSON input */}
        <textarea placeholder='Courses JSON' value={JSON.stringify(form.courses, null, 2)} onChange={e => setForm({...form, courses: JSON.parse(e.target.value)})} />
        <button type="submit">Upload</button>
      </form>
      {message && <p>{message}</p>}
    </div>
  );
}
