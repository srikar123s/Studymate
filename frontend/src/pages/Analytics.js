import React, { useEffect, useMemo, useCallback, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { Pie, Bar, Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import './Analytics.css';

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

const Analytics = () => {
  const { user } = useAuth();
  const [subjects, setSubjects] = useState([]);
  const [topicsBySubject, setTopicsBySubject] = useState({});
  const [sessions, setSessions] = useState([]);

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
    try {
      const subRes = await axios.get(`http://localhost:8000/api/subjects/?user_id=${user.userId}`, { headers: { ...authHeaders() } });
      const subs = Array.isArray(subRes.data) ? subRes.data : [];
      setSubjects(subs);
      if (subs.length > 0) {
        const results = await Promise.all(
          subs.map((s) =>
            axios
              .get(`http://localhost:8000/api/topics/subject/${s.id}?user_id=${user.userId}`, { headers: { ...authHeaders() } })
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
      const sessRes = await axios.get(`http://localhost:8000/api/schedule/?user_id=${user.userId}`, { headers: { ...authHeaders() } });
      setSessions(Array.isArray(sessRes.data) ? sessRes.data : []);
    } catch (e) {
      console.error('Failed to load analytics data:', e);
    }
  }, [user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const handler = () => fetchData();
    window.addEventListener('study:sessionUpdated', handler);
    return () => window.removeEventListener('study:sessionUpdated', handler);
  }, [fetchData]);

  const allTopics = useMemo(() => Object.values(topicsBySubject).flat(), [topicsBySubject]);
  const subjectMap = useMemo(() => new Map(subjects.map(s => [s.id, s])), [subjects]);
  const topicMap = useMemo(() => new Map(allTopics.map(t => [t.id, t])), [allTopics]);

  // Pie: Completed / In Progress / Not Started
  const pieData = useMemo(() => {
    const completed = allTopics.filter(t => t.completed).length;
    // In Progress: topics with at least one non-revision/exam session scheduled or completed, but not fully completed
    const topicHasWork = new Set();
    sessions.forEach(s => {
      if (s.notes === 'revision' || s.notes === 'exam') return;
      if (topicMap.has(s.topic_id)) topicHasWork.add(s.topic_id);
    });
    const inProgress = Array.from(topicHasWork).filter(tid => {
      const t = topicMap.get(tid);
      return t && !t.completed;
    }).length;
    const notStarted = Math.max(0, allTopics.length - completed - inProgress);
    return {
      labels: ['Completed', 'In Progress', 'Not Started'],
      datasets: [{
        data: [completed, inProgress, notStarted],
        backgroundColor: ['#2A7F62', '#F5C259', '#E57373'],
        borderColor: ['#FFFFFF', '#FFFFFF', '#FFFFFF'],
        borderWidth: 2,
      }],
    };
  }, [allTopics, sessions, topicMap]);

  // Bar: Study hours over last 7 days (completed sessions)
  const barData = useMemo(() => {
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      d.setHours(0,0,0,0);
      days.push(d);
    }
    const labels = days.map(d => d.toLocaleDateString(undefined, { weekday: 'short' }));
    const values = days.map(d => {
      const dayEnd = new Date(d); dayEnd.setHours(23,59,59,999);
      let minutes = 0;
      sessions.forEach(s => {
        const st = new Date(s.start_time);
        if (st >= d && st <= dayEnd && s.status === 'completed') {
          minutes += (Number(s.duration) || 0);
        }
      });
      return Math.round(minutes / 60 * 100) / 100; // hours with 2 decimals
    });
    return {
      labels,
      datasets: [{
        label: 'Hours Studied (completed)',
        data: values,
        backgroundColor: 'rgba(42, 127, 98, 0.6)',
        borderColor: 'rgba(42, 127, 98, 1)',
        borderWidth: 1,
      }],
    };
  }, [sessions]);

  // Line: Topics Completed over last 4 weeks (by completion date inferred from sessions)
  const lineData = useMemo(() => {
    // Determine completion date per topic: date when required non-revision completed sessions count is reached
    const requiredByDifficulty = (diff) => {
      const d = (diff || 'medium').toLowerCase();
      if (d === 'easy') return 1; if (d === 'hard') return 3; return 2;
    };
    const completions = [];
    const sessionsByTopic = new Map();
    sessions.forEach(s => {
      if (s.notes === 'revision' || s.notes === 'exam') return;
      if (s.status !== 'completed') return;
      const arr = sessionsByTopic.get(s.topic_id) || [];
      arr.push(s);
      sessionsByTopic.set(s.topic_id, arr);
    });
    sessionsByTopic.forEach((arr, tid) => {
      const t = topicMap.get(tid);
      if (!t) return;
      arr.sort((a,b) => new Date(a.end_time) - new Date(b.end_time));
      const need = requiredByDifficulty(t.difficulty);
      if (arr.length >= need) {
        const reach = arr[need-1];
        completions.push(new Date(reach.end_time));
      }
    });

    // Build last 4 weekly buckets (Sun-Sat or current day alignment)
    const now = new Date();
    const weekStarts = [];
    const startOfWeek = (d) => {
      const x = new Date(d);
      const day = x.getDay(); // 0=Sun
      x.setHours(0,0,0,0);
      x.setDate(x.getDate() - day); // back to Sunday
      return x;
    };
    let cur = startOfWeek(now);
    for (let i=3; i>=0; i--) {
      const w = new Date(cur);
      w.setDate(cur.getDate() - i*7);
      weekStarts.push(w);
    }
    const labels = weekStarts.map(w => {
      const end = new Date(w); end.setDate(w.getDate()+6);
      return `${w.toLocaleDateString(undefined,{month:'short',day:'numeric'})} - ${end.toLocaleDateString(undefined,{month:'short',day:'numeric'})}`;
    });
    const values = weekStarts.map(w => {
      const end = new Date(w); end.setDate(w.getDate()+6); end.setHours(23,59,59,999);
      return completions.filter(c => c >= w && c <= end).length;
    });

    return {
      labels,
      datasets: [{
        label: 'Topics Completed',
        data: values,
        fill: true,
        backgroundColor: 'rgba(245, 194, 89, 0.2)',
        borderColor: 'rgba(245, 194, 89, 1)',
        tension: 0.3,
      }],
    };
  }, [sessions, topicMap]);

  return (
    <div className="analytics-page">
      <h2>Your Study Analytics</h2>
      <div className="charts-grid">
        <div className="chart-container">
          <h3>Task Completion Status</h3>
          <Pie data={pieData} />
        </div>
        <div className="chart-container">
          <h3>Last 7 Days • Study Hours</h3>
          <Bar data={barData} />
        </div>
        <div className="chart-container">
          <h3>Subject Breakdown</h3>
          <Bar data={useMemo(() => {
            const labels = subjects.map(s => s.name);
            const inProgressTopics = new Set();
            sessions.forEach(s => {
              if (s.notes === 'revision' || s.notes === 'exam') return;
              inProgressTopics.add(s.topic_id);
            });
            const comp = [];
            const prog = [];
            const none = [];
            subjects.forEach(s => {
              const list = topicsBySubject[s.id] || [];
              const completed = list.filter(t => t.completed).length;
              const inProg = list.filter(t => inProgressTopics.has(t.id) && !t.completed).length;
              const notStarted = Math.max(0, list.length - completed - inProg);
              comp.push(completed); prog.push(inProg); none.push(notStarted);
            });
            return {
              labels,
              datasets: [
                { label: 'Completed', data: comp, backgroundColor: 'rgba(42,127,98,0.7)' },
                { label: 'In Progress', data: prog, backgroundColor: 'rgba(245,194,89,0.7)' },
                { label: 'Not Started', data: none, backgroundColor: 'rgba(229,115,115,0.7)' },
              ]
            };
          }, [subjects, topicsBySubject, sessions])} options={{
            responsive:true,
            plugins:{ legend:{ position:'bottom' } },
            scales:{ x:{ stacked:true }, y:{ stacked:true, ticks:{ stepSize:1, precision:0 } } }
          }} />
        </div>
        <div className="chart-container">
          <h3>Last 4 Weeks • Progress</h3>
          <Line data={lineData} />
        </div>
      </div>
    </div>
  );
};

export default Analytics;
