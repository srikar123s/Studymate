import React, { useEffect, useMemo, useState, useCallback } from 'react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import './Dashboard.css';
import '@fortawesome/fontawesome-free/css/all.min.css';


const Dashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [subjects, setSubjects] = useState([]);
  const [topicsBySubject, setTopicsBySubject] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [studyTip, setStudyTip] = useState('Take regular breaks every 25–30 minutes using the Pomodoro Technique.');
  const [profilePrefs, setProfilePrefs] = useState(null);

  const authHeaders = () => {
    const defaultAuth = axios.defaults.headers.common?.["Authorization"]; 
    if (defaultAuth) return { Authorization: defaultAuth };
    try {
      const stored = localStorage.getItem("user");
      if (!stored) return {};
      const parsed = JSON.parse(stored);
      if (parsed?.accessToken) {
        return { Authorization: `Bearer ${parsed.accessToken}` };
      }
    } catch (_) {}
    return {};
  };

  const fetchData = useCallback(async () => {
    if (!user || !user.userId) return;
    setIsLoading(true);
    try {
      // Load profile preferences
      try {
        const p = await axios.get(`http://localhost:8000/api/profile/${user.userId}`, { headers: { ...authHeaders() } });
        setProfilePrefs(p.data?.preferences || null);
      } catch (_) {}

      const subRes = await axios.get(
        `http://localhost:8000/api/subjects/?user_id=${user.userId}`,
        { headers: { ...authHeaders() } }
      );
      const subs = Array.isArray(subRes.data) ? subRes.data : [];
      setSubjects(subs);
      if (subs.length > 0) {
        const results = await Promise.all(
          subs.map((s) =>
            axios
              .get(
                `http://localhost:8000/api/topics/subject/${s.id}?user_id=${user.userId}`,
                { headers: { ...authHeaders() } }
              )
              .then((res) => ({ id: s.id, topics: res.data || [] }))
              .catch(() => ({ id: s.id, topics: [] }))
          )
        );
        const map = {};
        results.forEach((r) => { map[r.id] = r.topics; });
        setTopicsBySubject(map);
      } else {
        setTopicsBySubject({});
      }

      // Fetch all study sessions to power Today's Plan
      const sessRes = await axios.get(
        `http://localhost:8000/api/schedule/?user_id=${user.userId}`,
        { headers: { ...authHeaders() } }
      );
      setSessions(Array.isArray(sessRes.data) ? sessRes.data : []);
    } catch (e) {
      console.error('Failed to load dashboard data:', e);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchData();
  }, [user, fetchData]);

  useEffect(() => {
    const handler = () => fetchData();
    window.addEventListener('study:sessionUpdated', handler);
    return () => {
      window.removeEventListener('study:sessionUpdated', handler);
    };
  }, [fetchData]);

  const allTopics = useMemo(() => {
    return Object.values(topicsBySubject).flat();
  }, [topicsBySubject]);

  const totalTopics = allTopics.length;
  const completedTopics = allTopics.filter((t) => t.completed).length;
  const progressPct = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

  const daysLeft = useMemo(() => {
    // Compute the minimum days until the nearest upcoming exam date across subjects
    const today = new Date();
    const distances = (subjects || [])
      .map((s) => s.exam_date)
      .filter(Boolean)
      .map((d) => {
        const dt = new Date(d);
        // Only consider future dates
        const diffMs = dt.setHours(0,0,0,0) - today.setHours(0,0,0,0);
        return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      })
      .filter((n) => !isNaN(n));
    if (distances.length === 0) return 0;
    const min = Math.min(...distances);
    return min < 0 ? 0 : min;
  }, [subjects]);

  const upcomingExams = useMemo(() => {
    const today = new Date();
    const items = (subjects || [])
      .filter((s) => !!s.exam_date)
      .map((s) => {
        const dt = new Date(s.exam_date);
        const diff = Math.ceil((dt.setHours(0,0,0,0) - today.setHours(0,0,0,0)) / (1000*60*60*24));
        const list = topicsBySubject?.[s.id] || [];
        const topicTotal = list.length;
        const topicCompleted = list.filter((t) => t.completed).length;
        return { ...s, daysLeft: diff, topicTotal, topicCompleted };
      })
      .filter((s) => !isNaN(s.daysLeft) && s.daysLeft >= 0)
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .slice(0, 3);
    return items;
  }, [subjects, topicsBySubject]);

  // Nearest upcoming exam helper
  const nearestExam = useMemo(() => {
    const today = new Date();
    const withFutureDates = (subjects || [])
      .filter(s => !!s.exam_date)
      .map(s => ({
        subj: s,
        days: Math.ceil((new Date(s.exam_date).setHours(0,0,0,0) - today.setHours(0,0,0,0)) / (1000*60*60*24))
      }))
      .filter(x => !isNaN(x.days) && x.days >= 0)
      .sort((a,b) => a.days - b.days);
    return withFutureDates[0] || null;
  }, [subjects]);

  // Build maps for labeling sessions
  const subjectMap = useMemo(() => new Map(subjects.map(s => [s.id, s])), [subjects]);
  const topicMap = useMemo(() => {
    const all = Object.values(topicsBySubject).flat();
    return new Map(all.map(t => [t.id, t]));
  }, [topicsBySubject]);

  const todaySessions = useMemo(() => {
    const today = new Date();
    const t0 = new Date(today); t0.setHours(0,0,0,0);
    const t1 = new Date(today); t1.setHours(23,59,59,999);
    const items = (sessions || []).filter(s => {
      const st = new Date(s.start_time);
      return st >= t0 && st <= t1;
    }).map(s => {
      const t = topicMap.get(s.topic_id);
      const subj = t ? subjectMap.get(t.subject_id) : null;
      const isExam = s.notes === 'exam';
      const isRevision = s.notes === 'revision';
      const title = isExam
        ? `Exam: ${subj ? subj.name : 'Subject'}`
        : isRevision
          ? `Revision: ${subj ? subj.name : 'Subject'}`
          : `${subj ? subj.name : 'Subject'}: ${t ? t.name : 'Topic'}`;
      return {
        id: s.id,
        start: new Date(s.start_time),
        end: new Date(s.end_time),
        status: s.status,
        isExam,
        isRevision,
        title,
      };
    }).sort((a,b) => a.start - b.start);
    return items;
  }, [sessions, subjectMap, topicMap]);

  const toggleTodayCompletion = async (itemId) => {
    const item = todaySessions.find(x => x.id === itemId);
    if (!item || item.isExam) return;
    const newStatus = item.status === 'completed' ? 'pending' : 'completed';
    try {
      await axios.patch(`http://localhost:8000/api/schedule/${itemId}`,
        { status: newStatus },
        { headers: { 'Content-Type': 'application/json', ...authHeaders() } }
      );
      setSessions(prev => prev.map(s => s.id === itemId ? { ...s, status: newStatus } : s));
      window.dispatchEvent(new CustomEvent('study:sessionUpdated', { detail: { sessionId: itemId, status: newStatus } }));
    } catch (e) {
      console.error('Failed to update session from dashboard', e);
    }
  };

  // Streak and weekly goal
  const WEEKLY_TARGET_HOURS = Number(profilePrefs?.weekly_goal_hours ?? 10);
  const { streakDays, weekHours, weekPct } = useMemo(() => {
    const completedByDay = new Set();
    sessions.forEach(s => {
      if (s.status !== 'completed') return;
      const d = new Date(s.end_time || s.start_time);
      const key = new Date(d); key.setHours(0,0,0,0);
      completedByDay.add(key.getTime());
    });
    // streak
    let streak = 0;
    let cursor = new Date(); cursor.setHours(0,0,0,0);
    while (completedByDay.has(cursor.getTime())) {
      streak += 1; cursor = new Date(cursor); cursor.setDate(cursor.getDate()-1);
    }
    // week hours
    const startOfWeek = (d) => { const x=new Date(d); const day=x.getDay(); x.setHours(0,0,0,0); x.setDate(x.getDate()-day); return x; };
    const w0 = startOfWeek(new Date());
    const w1 = new Date(w0); w1.setDate(w0.getDate()+6); w1.setHours(23,59,59,999);
    let minutes = 0;
    sessions.forEach(s => {
      if (s.status !== 'completed') return;
      const st = new Date(s.start_time);
      if (st >= w0 && st <= w1) minutes += (Number(s.duration)||0);
    });
    const hours = Math.round((minutes/60)*100)/100;
    const pct = Math.max(0, Math.min(100, Math.round((hours / WEEKLY_TARGET_HOURS) * 100)));
    return { streakDays: streak, weekHours: hours, weekPct: pct };
  }, [sessions]);

  // Compute a dynamic study tip whenever data changes
  useEffect(() => {
    const tips = [];
    // Priority 1: very near exam
    if (nearestExam && nearestExam.days <= 2) {
      tips.push(`Your ${nearestExam.subj.name} exam is in ${nearestExam.days} day${nearestExam.days===1?'':'s'} — prioritize revision and short recall sessions.`);
    }
    // Priority 2: streak encouragement
    if (streakDays >= 3) {
      tips.push(`🔥 ${streakDays}-day streak! Keep it going with one focused session today.`);
    }
    // Priority 3: weekly goal pacing
    if (weekHours < 0.5 * WEEKLY_TARGET_HOURS) { // under half of weekly goal
      tips.push('You are under half your weekly goal — add one extra 30–45 min session today.');
    }
    // Priority 4: general actionable tips
    tips.push(
      'Use active recall: close notes and explain the topic out loud.',
      'Space your practice: revisit yesterday’s topic for 5 minutes.',
      'Write a 3-bullet summary after each session to cement learning.',
      'Switch subjects to avoid fatigue if focus drops.',
      'Do one past-paper question for your next exam subject.'
    );
    // Pick first priority match, otherwise rotate among general tips
    const choice = tips[0] || tips[Math.floor(Math.random()*tips.length)];
    setStudyTip(choice);
  }, [nearestExam, streakDays, weekHours, weekPct, sessions.length, totalTopics, completedTopics]);

  return (
    <div className="dashboard-root">
      

      {/* Stats container with rounded border like screenshot */}
      <div className="stats-wrapper">
        <div className="stat-card total">
          <div className="stat-left"><i className="fas fa-book"></i></div>
          <div className="stat-right">
            <div className="stat-value">{totalTopics}</div>
            <div className="stat-label">Total Topics</div>
          </div>
        </div>

        <div className="stat-card completed">
          <div className="stat-left"><i className="fas fa-check-circle"></i></div>
          <div className="stat-right">
            <div className="stat-value">{completedTopics}</div>
            <div className="stat-label">Completed</div>
          </div>
        </div>

        <div className="stat-card days">
          <div className="stat-left"><i className="fas fa-calendar-day"></i></div>
          <div className="stat-right">
            <div className="stat-value">{daysLeft}</div>
            <div className="stat-label">Days Left</div>
          </div>
        </div>

        <div className="stat-card progress">
          <div className="stat-left"><i className="fas fa-chart-line"></i></div>
          <div className="stat-right">
            <div className="stat-value">{progressPct}%</div>
            <div className="stat-label">Progress</div>
          </div>
        </div>
      </div>

      {/* Upcoming exams mini-list */}
      <div className="upcoming-exams">
        <div className="upcoming-title"><i className="fas fa-hourglass-half"></i> Upcoming exams</div>
        {upcomingExams.length > 0 ? (
          <ul className="upcoming-list">
            {upcomingExams.map((s) => (
              <li key={s.id} className="upcoming-item">
                <span className="upcoming-name">{s.name}</span>
                <span className="upcoming-date">{s.exam_date}</span>
                <span className="upcoming-count">{s.topicCompleted}/{s.topicTotal} done</span>
                <span className="upcoming-days-badge">{s.daysLeft} days</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="upcoming-empty">No future exam dates. Add exam dates in Make Schedule.</div>
        )}
      </div>

      {/* Two-column main area */}
      <div className="main-grid">
        {/* Left: Today's plan (big) */}
        <div className="left-column">
          <div className="section-title"><i className="fas fa-calendar"></i> Today's Study Plan</div>
          <div className="plan-card">
            {todaySessions.length === 0 ? (
              <div className="plan-empty">
                <div className="plan-icon">📅</div>
                <h4>No sessions scheduled for today.</h4>
                <p>Enjoy your day or add some topics to get started!</p>
              </div>
            ) : (
              <div style={{width:'100%'}}>
                <ul style={{listStyle:'none', margin:0, padding:0, display:'flex', flexDirection:'column', gap:'10px'}}>
                  {todaySessions.map(item => (
                    <li key={item.id} style={{
                      display:'grid',
                      gridTemplateColumns:'120px 1fr auto',
                      alignItems:'center',
                      gap:'12px',
                      background:'rgba(255,255,255,0.08)',
                      borderRadius:'10px',
                      padding:'10px 12px'
                    }}>
                      <span style={{fontWeight:700}}>
                        {item.start.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })}
                        {' - '}
                        {item.end.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })}
                      </span>
                      <span style={{overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{item.title}</span>
                      <span style={{justifySelf:'end', display:'flex', alignItems:'center', gap:'8px'}}>
                        {!item.isExam && !item.isRevision && (
                          <input type="checkbox" checked={item.status==='completed'} onChange={()=>toggleTodayCompletion(item.id)} />
                        )}
                        {item.isExam ? (
                          <span style={{background:'#fde2e2', color:'#7a1212', fontWeight:700, padding:'4px 8px', borderRadius:999}}>Exam</span>
                        ) : item.isRevision ? (
                          <span style={{background:'#fff3cd', color:'#5c3c00', fontWeight:700, padding:'4px 8px', borderRadius:999}}>Revision</span>
                        ) : item.status === 'completed' ? (
                          <span style={{background:'#a5d6a7', color:'#0b2e13', fontWeight:700, padding:'4px 8px', borderRadius:999}}>Done</span>
                        ) : (
                          <span style={{background:'#e2e3ff', color:'#1f2937', fontWeight:700, padding:'4px 8px', borderRadius:999}}>Planned</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Right: Tip & Quick Actions */}
        <aside className="right-column">
          <div className="tip-card">
            <div className="tip-title">💡 Daily Tip</div>
            <div className="tip-body">{studyTip}</div>
          </div>


          <div className="quick-actions-card">
            <div className="qa-title">GOALS & STREAK</div>
            <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
              <div><strong>Weekly Goal</strong></div>
              <div>{weekHours}/{WEEKLY_TARGET_HOURS} hrs</div>
            </div>
            <div style={{height:10, background:'#eee', borderRadius:6, overflow:'hidden'}}>
              <div style={{width:`${weekPct}%`, height:'100%', background:'#1f6b45'}}></div>
            </div>
            <div style={{marginTop:8}}>
              🔥 <strong>Streak:</strong> {streakDays} day{streakDays===1?'':'s'}
            </div>
          </div>
        </aside>
      </div>

      {/* Floating chat (optional) */}
      
    </div>
  );
};

export default Dashboard;
