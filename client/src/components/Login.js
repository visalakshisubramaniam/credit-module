// client/src/components/Login.js
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { login as apiLogin, saveToken } from '../api';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('student'); // optionally used in UI only
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Use the api.login helper (it will save the token automatically)
      const data = await apiLogin(username, password);

      // apiLogin already called saveToken in api.js, but we also ensure it's saved
      if (data && data.token) {
        saveToken(data.token);
      }

      // Redirect based on role returned by server
      if (data.role === 'staff') {
        navigate('/'); // staff root page shows all students
      } else {
        navigate('/dashboard'); // student dashboard route in App.js
      }
    } catch (err) {
      // err may be an Axios error object or thrown value; normalize message
      let msg = 'Login failed';
      if (err && err.response && err.response.data && err.response.data.message) {
        msg = err.response.data.message;
      } else if (err && err.message) {
        msg = err.message;
      } else if (typeof err === 'string') {
        msg = err;
      }
      alert(msg);
    } finally {
      setLoading(false);
    }
  };

  // Quick test helper UI: sample credential hints (dev only)
  const fillStudent = () => {
    setUsername('s1001');
    setPassword('student1');
    setRole('student');
  };
  const fillStaff = () => {
    setUsername('admin');
    setPassword('adminpass');
    setRole('staff');
  };

  return (
    <div style={{ maxWidth: 420, margin: '24px auto', padding: 16 }}>
      <h2>Login</h2>

      <div style={{ marginBottom: 8 }}>
        <label>
          Role:&nbsp;
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="student">Student</option>
            <option value="staff">Staff</option>
          </select>
        </label>
      </div>

      <form onSubmit={onSubmit}>
        <div style={{ marginBottom: 8 }}>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="username"
            style={{ width: '100%', padding: 8 }}
            required
          />
        </div>

        <div style={{ marginBottom: 12 }}>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="password"
            style={{ width: '100%', padding: 8 }}
            required
          />
        </div>

        <button type="submit" disabled={loading} style={{ padding: '8px 16px' }}>
          {loading ? 'Logging in…' : 'Login'}
        </button>
      </form>

      <div style={{ marginTop: 12 }}>
        <button onClick={fillStudent} style={{ marginRight: 8 }}>
          Fill student creds
        </button>
        <button onClick={fillStaff}>Fill staff creds</button>
      </div>

      
    </div>
  );
}
