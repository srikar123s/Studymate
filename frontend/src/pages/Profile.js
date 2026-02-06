import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext.js';
import { useNavigate } from 'react-router-dom';
import './Profile.css';

const Profile = () => {
  const { user } = useAuth();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState(null);
  const [saved, setSaved] = useState(false);

  const authHeaders = () => {
    const def = axios.defaults.headers.common?.['Authorization'];
    if (def) return { Authorization: def };
    try {
      const stored = localStorage.getItem('user');
      if (!stored) return {};
      const parsed = JSON.parse(stored);
      if (parsed?.accessToken) return { Authorization: `Bearer ${parsed.accessToken}` };
    } catch (_) {}
    return {};
  };

  useEffect(() => {
    const load = async () => {
      if (!user?.userId) return;
      setLoading(true);
      setError('');
      try {
        const res = await axios.get(`http://localhost:8000/api/profile/${user.userId}`, { headers: { ...authHeaders() } });
        setProfile(res.data);
      } catch (e) {
        setError('Failed to load profile');
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [user]);

  const [form, setForm] = useState({
    name: '',
    email: '',
    weekly_goal_hours: 10,
    start_hour: 18,
    session_minutes: 60,
    max_sessions_per_day: 2,
    skip_weekends: false,
  });

  useEffect(() => {
    if (!profile) return;
    setForm({
      name: profile?.name || '',
      email: profile?.email || '',
      weekly_goal_hours: profile?.preferences?.weekly_goal_hours ?? 10,
      start_hour: profile?.preferences?.start_hour ?? 18,
      session_minutes: profile?.preferences?.session_minutes ?? 60,
      max_sessions_per_day: profile?.preferences?.max_sessions_per_day ?? 2,
      skip_weekends: !!profile?.preferences?.skip_weekends,
    });
  }, [profile]);

  // Determine if form has unsaved changes compared to loaded profile
  const isDirty = useMemo(() => {
    if (!profile) return true; // before load, allow saving
    const pref = profile.preferences || {};
    const num = (v) => Number(v ?? 0);
    return (
      (form.name || '') !== (profile.name || '') ||
      (form.email || '') !== (profile.email || '') ||
      num(form.weekly_goal_hours) !== num(pref.weekly_goal_hours) ||
      num(form.start_hour) !== num(pref.start_hour) ||
      num(form.session_minutes) !== num(pref.session_minutes) ||
      num(form.max_sessions_per_day) !== num(pref.max_sessions_per_day) ||
      Boolean(form.skip_weekends) !== Boolean(pref.skip_weekends)
    );
  }, [form, profile]);

  const userName = form.name || (profile?.email ? profile.email.split('@')[0] : 'User');
  const userInitial = (userName || 'U').charAt(0).toUpperCase();

  // 24h <-> 12h helpers for start time (shown in Indian 12-hour format)
  const to12h = (h24) => {
    const n = Number(h24 ?? 0);
    const am = n < 12;
    let h = n % 12;
    if (h === 0) h = 12;
    return { h, am };
  };
  const to24h = (h12, am) => {
    let h = (Number(h12) % 12) || 12;
    if (!am && h !== 12) return h + 12;
    if (am && h === 12) return 0;
    return h % 24;
  };
  const start12 = to12h(form.start_hour);

  const onSave = async () => {
    if (!user?.userId) return;
    setLoading(true);
    setError('');
    try {
      const payload = {
        name: form.name || null,
        email: form.email || null,
        preferences: {
          weekly_goal_hours: Number(form.weekly_goal_hours) || 0,
          start_hour: Number(form.start_hour) || 18,
          session_minutes: Number(form.session_minutes) || 60,
          max_sessions_per_day: Number(form.max_sessions_per_day) || 2,
          skip_weekends: !!form.skip_weekends,
        },
      };
  const res = await axios.put(`http://localhost:8000/api/profile/${user.userId}`, payload, { headers: { 'Content-Type': 'application/json', ...authHeaders() } });
  setProfile(res.data);
  // Notify other pages that preferences changed
  window.dispatchEvent(new CustomEvent('study:profileUpdated', { detail: { userId: user.userId } }));
      setSaved(true);
      setTimeout(() => setSaved(false), 1600);
    } catch (e) {
      setError('Failed to save');
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="profile-page">
      <h2>Your Profile</h2>
      <div className="profile-card">
        <div className="profile-avatar">{userInitial}</div>
        <div className="profile-info">
          <h3>{userName}</h3>
          <p>{form.email || '—'}</p>
        </div>

        <div className="profile-form-grid">
          <div className="form-row">
            <label>Display name</label>
            <input type="text" value={form.name} onChange={(e)=>setForm(f=>({...f, name:e.target.value}))} placeholder="Your name" />
          </div>
          <div className="form-row">
            <label>Email</label>
            <input type="email" value={form.email} onChange={(e)=>setForm(f=>({...f, email:e.target.value}))} placeholder="you@example.com" />
          </div>

          <div className="form-row">
            <label>Weekly study goal (hours)</label>
            <input type="number" min="0" max="200" value={form.weekly_goal_hours} onChange={(e)=>setForm(f=>({...f, weekly_goal_hours:e.target.value}))} />
          </div>
          <div className="form-row">
            <label>Daily start time (IST)</label>
            <div className="profile-time-inline">
              <select
                className="time-select"
                value={start12.h}
                onChange={(e)=>{
                  const newH = Number(e.target.value);
                  const new24 = to24h(newH, start12.am);
                  setForm(f => ({...f, start_hour: new24}));
                }}
              >
                {[1,2,3,4,5,6,7,8,9,10,11,12].map(h => (
                  <option key={h} value={h}>{h}</option>
                ))}
              </select>
              <select
                className="time-select"
                value={start12.am ? 'AM' : 'PM'}
                onChange={(e)=>{
                  const isAm = e.target.value === 'AM';
                  const new24 = to24h(start12.h, isAm);
                  setForm(f => ({...f, start_hour: new24}));
                }}
              >
                <option value="AM">AM</option>
                <option value="PM">PM</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <label>Session duration (minutes)</label>
            <input type="number" min="15" max="300" step="5" value={form.session_minutes} onChange={(e)=>setForm(f=>({...f, session_minutes:e.target.value}))} />
          </div>
          <div className="form-row">
            <label>Max sessions per day</label>
            <input type="number" min="1" max="6" value={form.max_sessions_per_day} onChange={(e)=>setForm(f=>({...f, max_sessions_per_day:e.target.value}))} />
          </div>
          <div className="form-row checkbox">
            <label>
              <input type="checkbox" checked={form.skip_weekends} onChange={(e)=>setForm(f=>({...f, skip_weekends:e.target.checked}))} />
              Skip weekends
            </label>
          </div>
        </div>

        {error && <div className="profile-error">{error}</div>}
        {saved && !error && <div className="profile-success">Preferences saved</div>}
        <div className="profile-actions" style={{ display:'flex', gap:12, flexWrap:'wrap' }}>
          <button onClick={onSave} disabled={loading || !isDirty}>
            {loading ? 'Saving...' : saved ? 'Saved!' : isDirty ? 'Save Preferences' : 'Saved'}
          </button>
          <button
            type="button"
            onClick={() => { logout(); navigate('/login'); }}
            style={{ background:'#e53e3e' }}
          >
            Logout
          </button>
        </div>
      </div>
    </div>
  );
};

export default Profile;
