import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { Calendar, momentLocalizer } from 'react-big-calendar';
import withDragAndDrop from 'react-big-calendar/lib/addons/dragAndDrop';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import moment from 'moment';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import './ViewSchedule.css';

moment.locale('en-in');
const localizer = momentLocalizer(moment);
const DnDCalendar = withDragAndDrop(Calendar);

const ViewSchedule = () => {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [topics, setTopics] = useState([]);
  const [selectedDate, setSelectedDate] = useState(new Date());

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

  useEffect(() => {
    const load = async () => {
      if (!user || !user.userId) return;
      try {
        // Load subjects for names
        const subRes = await axios.get(`http://localhost:8000/api/subjects/?user_id=${user.userId}`, { headers: { ...authHeaders() } });
        const subs = Array.isArray(subRes.data) ? subRes.data : [];
        setSubjects(subs);
        // Build subject color map
        const palette = ['#3b82f6','#10b981','#f59e0b','#ef4444','#8b5cf6','#ec4899','#14b8a6','#84cc16'];
        const colorBySubject = new Map(subs.map((s, idx) => [s.id, palette[idx % palette.length]]));
        // Load all topics across subjects to map names
        const topicPromises = subs.map(s => axios.get(`http://localhost:8000/api/topics/subject/${s.id}?user_id=${user.userId}`, { headers: { ...authHeaders() } }).then(r => r.data).catch(() => []));
        const topicsLists = await Promise.all(topicPromises);
        const allTopics = topicsLists.flat();
        setTopics(allTopics);
        // Load study sessions
        const sessRes = await axios.get(`http://localhost:8000/api/schedule/?user_id=${user.userId}`, { headers: { ...authHeaders() } });
        const sessions = Array.isArray(sessRes.data) ? sessRes.data : [];
        // Join for Calendar events
        const topicMap = new Map(allTopics.map(t => [t.id, t]));
        const subjMap = new Map(subs.map(s => [s.id, s]));
        const evts = sessions.map(s => {
          const t = topicMap.get(s.topic_id);
          const subj = t ? subjMap.get(t.subject_id) : null;
          const isRevision = s.notes === 'revision';
          const isExam = s.notes === 'exam';
          const title = isExam
            ? `Exam: ${subj ? subj.name : 'Subject'}`
            : isRevision
              ? `Revision: ${subj ? subj.name : 'Subject'}`
              : `${subj ? subj.name : 'Subject'}: ${t ? t.name : 'Topic'}`;
          return {
            id: s.id,
            title,
            start: new Date(s.start_time),
            end: new Date(s.end_time),
            isCompleted: s.status === 'completed',
            isRevision,
            isExam,
            topicId: s.topic_id,
            notes: s.notes,
            status: s.status,
            subjectId: t ? t.subject_id : null,
            subjectColor: t && colorBySubject.get(t.subject_id) ? colorBySubject.get(t.subject_id) : '#94a3b8',
          };
        });
        setEvents(evts);
      } catch (e) {
        console.error('Failed to load schedule:', e);
      }
    };
    load();
  }, [user]);

  const handleSelectSlot = ({ start }) => {
    setSelectedDate(start);
  };

  const toggleCompletion = async (eventId) => {
    const evt = events.find(e => e.id === eventId);
    if (!evt) return;
    const newStatus = evt.isCompleted ? 'pending' : 'completed';
    try {
      await axios.patch(`http://localhost:8000/api/schedule/${eventId}`,
        { status: newStatus },
        { headers: { 'Content-Type': 'application/json', ...authHeaders() } }
      );
      // Optimistically update UI
      setEvents(prev => prev.map((event) =>
        event.id === eventId ? { ...event, isCompleted: !event.isCompleted } : event
      ));
      // Notify other pages (Dashboard) to refresh progress
      window.dispatchEvent(new CustomEvent('study:sessionUpdated', {
        detail: { sessionId: eventId, status: newStatus }
      }));
    } catch (e) {
      console.error('Failed to update session status', e);
    }
  };

  const dailyTasks = events.filter(event => 
    moment(event.start).isSame(selectedDate, 'day')
  );

  const eventStyleGetter = (event) => {
    let bg = '#e2e3ff';
    let color = '#1f2937';
    if (event.isExam) {
      bg = '#fde2e2';
      color = '#7a1212';
    } else if (event.isRevision) {
      bg = '#fff3cd';
      color = '#5c3c00';
    } else if (event.isCompleted) {
      bg = '#a5d6a7';
      color = '#0b2e13';
    }
    return {
      style: {
        backgroundColor: bg,
        color,
        borderRadius: '8px',
        border: `2px solid ${event.subjectColor || 'rgba(0,0,0,0.06)'}`,
        borderLeftWidth: '6px',
        display: 'block'
      }
    };
  };

  const onEventDrop = async ({ event, start, end }) => {
    try {
      const durationMin = Math.round((end.getTime() - start.getTime()) / 60000);
      await axios.put(`http://localhost:8000/api/schedule/${event.id}`,
        {
          topic_id: event.topicId,
          user_id: user.userId,
          start_time: start.toISOString(),
          end_time: end.toISOString(),
          duration: durationMin,
          status: event.status,
          notes: event.notes || null,
        },
        { headers: { 'Content-Type': 'application/json', ...authHeaders() } }
      );
      setEvents(prev => prev.map(e => e.id === event.id ? { ...e, start, end } : e));
      window.dispatchEvent(new CustomEvent('study:sessionUpdated', { detail: { sessionId: event.id, moved: true } }));
    } catch (err) {
      console.error('Failed to reschedule event', err);
    }
  };

  return (
    <div className="view-schedule">
      <h2>Your Study Calendar</h2>
      <div className="legend">
        <span className="legend-item"><span className="legend-dot planned"></span> Planned</span>
        <span className="legend-item"><span className="legend-dot revision"></span> Revision</span>
        <span className="legend-item"><span className="legend-dot exam"></span> Exam</span>
        <span className="legend-item"><span className="legend-dot completed"></span> Completed</span>
      </div>
      <div className="schedule-container">
        <div className="calendar-container">
          <DndProvider backend={HTML5Backend}>
          <DnDCalendar
            localizer={localizer}
            events={events}
            startAccessor="start"
            endAccessor="end"
            style={{ height: '100%' }}
            onSelectSlot={handleSelectSlot}
            selectable
            eventPropGetter={eventStyleGetter}
            onEventDrop={onEventDrop}
            resizable={false}
            draggableAccessor={() => true}
            culture="en-IN"
            formats={{
              timeGutterFormat: 'h:mm A',
              eventTimeRangeFormat: ({ start, end }, culture, loc) =>
                `${loc.format(start, 'h:mm A', culture)} – ${loc.format(end, 'h:mm A', culture)}`,
              agendaTimeRangeFormat: ({ start, end }, culture, loc) =>
                `${loc.format(start, 'h:mm A', culture)} – ${loc.format(end, 'h:mm A', culture)}`,
            }}
          />
          </DndProvider>
        </div>
        <div className="checklist-container">
          <h3>Tasks for {moment(selectedDate).format('MMMM Do, YYYY')}</h3>
          {dailyTasks.length > 0 ? (
            dailyTasks.map(task => (
              <div key={task.id} className={`checklist-item ${task.isCompleted ? 'completed' : ''}`}>
                {task.isExam ? (
                  <label>{task.title}</label>
                ) : (
                  <>
                    <input 
                      type="checkbox"
                      checked={task.isCompleted}
                      onChange={() => toggleCompletion(task.id)}
                    />
                    <label>{task.title}</label>
                  </>
                )}
              </div>
            ))
          ) : (
            <p>No tasks for this day.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default ViewSchedule;
