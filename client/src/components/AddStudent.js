import { useState } from 'react';
import { addOrUpdateStudent } from '../api';

export default function AddStudent() {
  const [form, setForm] = useState({ studentId: '', name: '', batch: '', semester: 0 });
  const [message, setMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await addOrUpdateStudent(form);
      setMessage('Student added/updated successfully!');
    } catch (err) {
      setMessage('Error: ' + err.message);
    }
  };

  return (
    <div>
      <h2>Add / Update Student</h2>
      <form onSubmit={handleSubmit}>
        <input placeholder="Student ID" value={form.studentId} onChange={e => setForm({...form, studentId: e.target.value})} required />
        <input placeholder="Name" value={form.name} onChange={e => setForm({...form, name: e.target.value})} required />
        <input placeholder="Batch" type="number" value={form.batch} onChange={e => setForm({...form, batch: Number(e.target.value)})} required />
        <input placeholder="Semester" type="number" value={form.semester} onChange={e => setForm({...form, semester: Number(e.target.value)})} required />
        <button type="submit">Save</button>
      </form>
      {message && <p>{message}</p>}
    </div>
  );
}
