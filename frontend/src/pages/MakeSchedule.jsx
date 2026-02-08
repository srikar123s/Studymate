import React, { useState, useEffect } from "react";
import axios from "axios";
import { toast } from 'react-hot-toast';
import { useAuth } from "../contexts/AuthContext.jsx";
import { useNavigate } from "react-router-dom";
import "./MakeSchedule.css";

const MakeSchedule = () => {
  const [topics, setTopics] = useState([]);
  const [file, setFile] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [topicsBySubject, setTopicsBySubject] = useState({});
  const [difficultyFilter, setDifficultyFilter] = useState("all");
    const [editingSubjectDateId, setEditingSubjectDateId] = useState(null);
    const [editingSubjectExamDate, setEditingSubjectExamDate] = useState("");
    const [showNewSubject, setShowNewSubject] = useState(false);
    const [newSubjectName, setNewSubjectName] = useState("");
    const [newSubjectExamDate, setNewSubjectExamDate] = useState("");
    const [isCreatingSubject, setIsCreatingSubject] = useState(false);
    const [showAddTopicForm, setShowAddTopicForm] = useState(false);
    const [newTopicSubjectId, setNewTopicSubjectId] = useState("");
    const [newTopicName, setNewTopicName] = useState("");
    const [isSavingTopic, setIsSavingTopic] = useState(false);
    const [isGeneratingSchedule, setIsGeneratingSchedule] = useState(false);
    const navigate = useNavigate();
    const { user } = useAuth();
    const [profilePrefs, setProfilePrefs] = useState(null);

    const authHeaders = () => {
      let defaultAuth = undefined;
      try {
        if (
          axios &&
          axios.defaults &&
          axios.defaults.headers &&
          axios.defaults.headers.common
        ) {
          defaultAuth = axios.defaults.headers.common["Authorization"];
        }
      } catch (e) {}
      if (defaultAuth) return { Authorization: defaultAuth };

      try {
        const stored = localStorage.getItem("user");
        if (!stored) return {};
        const parsed = JSON.parse(stored);
        const token = parsed && parsed.accessToken;
        if (token) return { Authorization: `Bearer ${token}` };
      } catch (e) {}
      return {};
    };

    const fetchTopicsForSubject = async (subjectId) => {
      if (!user || !subjectId) return;
      try {
        const response = await axios.get(
          `http://localhost:8000/api/topics/subject/${subjectId}?user_id=${user.userId}`,
          { headers: { ...authHeaders() } }
        );
        const list = response.data || [];
        setTopics(list);
        setTopicsBySubject((prev) => ({ ...prev, [subjectId]: list }));
      } catch (error) {
        console.error("Error fetching topics:", error);
        setTopics([]);
      }
    };

    const fetchAllTopicsForSubjects = async (subs) => {
      if (!user || !Array.isArray(subs) || subs.length === 0) return;
      try {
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
        results.forEach((r) => {
          map[r.id] = r.topics;
        });
        setTopicsBySubject(map);
      } catch (e) {
        console.error("Error fetching topics for all subjects:", e);
      }
    };

    useEffect(() => {
      const fetchSubjects = async () => {
        if (user && user.userId) {
          try {
            try {
              const p = await axios.get(
                `http://localhost:8000/api/profile/${user.userId}`,
                { headers: { ...authHeaders() } }
              );
              const prefs = p && p.data ? p.data.preferences : null;
              setProfilePrefs(prefs || null);
            } catch (e) {}

            const response = await axios.get(
              `http://localhost:8000/api/subjects/?user_id=${user.userId}`,
              { headers: { ...authHeaders() } }
            );
            const subs = response.data || [];
            setSubjects(subs);
            if (subs.length > 0) {
              setSelectedSubject(subs[0].id);
            }
            await fetchAllTopicsForSubjects(subs);
          } catch (error) {
            console.error("Error fetching subjects:", error);
          }
        }
      };
      fetchSubjects();
    }, [user]);

    useEffect(() => {
      if (selectedSubject) {
        fetchTopicsForSubject(selectedSubject);
        setNewTopicSubjectId(selectedSubject);
      }
    }, [selectedSubject, user]);

    const handleFileChange = (e) => setFile(e.target.files[0]);

    const handleCreateSubject = async () => {
      if (!user || !newSubjectName.trim()) return;
      setIsCreatingSubject(true);
      try {
        const payload = {
          name: newSubjectName.trim(),
          exam_date: newSubjectExamDate || null,
          color: "#3B82F6",
          user_id: String(user.userId),
        };
        const res = await axios.post(
          "http://localhost:8000/api/subjects/",
          payload,
          { headers: { ...authHeaders() } }
        );
        const created = res.data;
        setSubjects((prev) => [created, ...prev]);
        setSelectedSubject(created.id);
        setNewSubjectName("");
        setNewSubjectExamDate("");
        setShowNewSubject(false);
      } catch (err) {
        console.error("Failed to create subject:", err);
      } finally {
        setIsCreatingSubject(false);
      }
    };

    const handleFileUpload = async () => {
      if (!file) return;
      const formData = new FormData();
      formData.append("file", file);
      setIsLoading(true);
      try {
        const ocrResponse = await axios.post(
          "http://localhost:8000/api/ml/ocr",
          formData,
          { headers: { "Content-Type": "multipart/form-data", ...authHeaders() } }
        );
        const text = ocrResponse && ocrResponse.data ? ocrResponse.data.text : "";
        if (!text || !String(text).trim()) {
          toast("No text could be extracted from the file. Try another file or add topics manually.");
          return;
        }
        const difficultyResponse = await axios.post(
          "http://localhost:8000/api/ml/estimate-difficulty",
          { text },
          { headers: { ...authHeaders() } }
        );
        const estimatedTopics = difficultyResponse && difficultyResponse.data ? difficultyResponse.data.topics : [];
        if (!Array.isArray(estimatedTopics) || estimatedTopics.length === 0) {
          toast("No topics found in the extracted text.");
          return;
        }

        const topicsToCreate = estimatedTopics.map((topic) => ({
          name: topic.name,
          difficulty: (topic.difficulty || "medium").toLowerCase(),
          subject_id: selectedSubject,
          user_id: user.userId,
        }));

        await axios.post(
          "http://localhost:8000/api/topics/",
          topicsToCreate,
          { headers: { ...authHeaders() } }
        );

        toast.success(`Added ${topicsToCreate.length} topic${topicsToCreate.length > 1 ? "s" : ""}.`);

        fetchTopicsForSubject(selectedSubject);
      } catch (error) {
        const status = error && error.response ? error.response.status : undefined;
        if (status === 400) {
          toast("No new topics to add (duplicates or empty).", { icon: "⚠️" });
        } else {
          console.error("Error:", error);
          toast.error("Something went wrong while processing the file.");
        }
      } finally {
        setIsLoading(false);
      }
    };

    const handleGenerateSchedule = async () => {
      if (!user || !user.userId) return;
      setIsGeneratingSchedule(true);
      try {
        const payload = {
          user_id: user.userId,
          start_hour: profilePrefs && profilePrefs.start_hour !== undefined ? profilePrefs.start_hour : undefined,
          session_minutes: profilePrefs && profilePrefs.session_minutes !== undefined ? profilePrefs.session_minutes : undefined,
          skip_weekends: profilePrefs && typeof profilePrefs.skip_weekends !== "undefined" ? profilePrefs.skip_weekends : undefined,
          max_sessions_per_day: profilePrefs && profilePrefs.max_sessions_per_day !== undefined ? profilePrefs.max_sessions_per_day : undefined,
        };
        const res = await axios.post(
          "http://localhost:8000/api/schedule/generate",
          payload,
          { headers: { ...authHeaders() } }
        );
        const createdVal = res && res.data ? res.data.created : 0;
        const created = Number(createdVal || 0);
        if (created > 0) {
          toast.success(`Created ${created} study session${created > 1 ? "s" : ""}.`);
          navigate("/view-schedule");
        } else {
          toast("No sessions created. Ensure subjects have future exam dates and topics.");
        }
      } catch (e) {
        console.error("Failed to generate schedule:", e);
        toast.error("Could not generate schedule");
      } finally {
        setIsGeneratingSchedule(false);
      }
    };

    const handleDeleteTopic = async (topicId, subjectId) => {
      if (!user || !topicId) return;
      try {
        await axios.delete(
          `http://localhost:8000/api/topics/${topicId}?user_id=${user.userId}`,
          { headers: { ...authHeaders() } }
        );
        setTopics((prev) => prev.filter((t) => t.id !== topicId));
        setTopicsBySubject((prev) => {
          const copy = { ...prev };
          const list = (copy[subjectId] || []).filter((t) => t.id !== topicId);
          copy[subjectId] = list;
          return copy;
        });
      } catch (err) {
        console.error("Failed to delete topic:", err);
      }
    };

    const [editingTopicId, setEditingTopicId] = useState(null);
    const [editingTopicName, setEditingTopicName] = useState("");
    const [editingTopicDifficulty, setEditingTopicDifficulty] = useState("medium");

    const startEditTopic = (topic) => {
      setEditingTopicId(topic.id);
      setEditingTopicName(topic.name || "");
      setEditingTopicDifficulty((topic.difficulty || "medium").toLowerCase());
    };

    const cancelEditTopic = () => {
      setEditingTopicId(null);
      setEditingTopicName("");
      setEditingTopicDifficulty("medium");
    };

    const saveEditTopic = async () => {
      if (!editingTopicId || !editingTopicName.trim()) return;
      try {
        const res = await axios.put(
          `http://localhost:8000/api/topics/${editingTopicId}?user_id=${user.userId}`,
          { name: editingTopicName.trim(), difficulty: editingTopicDifficulty },
          { headers: { ...authHeaders() } }
        );
        const updated = { ...res.data, difficulty: editingTopicDifficulty };
        setTopics((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        const subjId = updated.subject_id;
        setTopicsBySubject((prev) => {
          const copy = { ...prev };
          const list = (copy[subjId] || []).map((t) => (t.id === updated.id ? updated : t));
          copy[subjId] = list;
          return copy;
        });
        await fetchTopicsForSubject(updated.subject_id);
        cancelEditTopic();
      } catch (err) {
        console.error("Failed to update topic:", err);
      }
    };

    const updateTopicDifficulty = async (topic, newDifficulty, subjectId) => {
      setEditingTopicDifficulty(newDifficulty);
      try {
        const res = await axios.put(
          `http://localhost:8000/api/topics/${topic.id}?user_id=${user.userId}`,
          { difficulty: newDifficulty },
          { headers: { ...authHeaders() } }
        );
        const updated = { ...res.data, difficulty: newDifficulty };
        setTopics((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        setTopicsBySubject((prev) => {
          const copy = { ...prev };
          const list = (copy[subjectId] || []).map((t) => (t.id === updated.id ? updated : t));
          copy[subjectId] = list;
          return copy;
        });
        await fetchTopicsForSubject(subjectId);
      } catch (e) {
        console.error("Failed to update difficulty:", e);
      }
    };

    return (
      <div className="make-schedule-container">
        <h2 className="page-title">Make Study Schedule</h2>

        <div className="make-schedule-layout">
          <div className="study-topics-card">
            <div className="card-header">
              <h3>Your Study Topics</h3>
              <span className="topic-count">
                {Object.values(topicsBySubject).reduce((sum, arr) => sum + (arr ? arr.length : 0), 0)} topics
              </span>
            </div>
            <div className="card-body">
              <div className="topics-filter-bar">
                <div className="filter-group">
                  <label>Difficulty:</label>
                  <select value={difficultyFilter} onChange={(e) => setDifficultyFilter(e.target.value)}>
                    <option value="all">All</option>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
              </div>
              {subjects.length === 0 ? (
                <div className="no-topics">
                  <i className="fas fa-book-open"></i>
                  <p>No subjects yet.</p>
                  <small>Create a subject to start adding topics.</small>
                </div>
              ) : (
                subjects.map((subj) => {
                  const subjTopics = topicsBySubject[subj.id] || [];
                  let display = subjTopics;
                  if (difficultyFilter !== "all") {
                    display = display.filter((t) => (t.difficulty || "").toLowerCase() === difficultyFilter);
                  }
                  return (
                    <div key={subj.id} className="subject-topics-block">
                      <h4 className="subject-topics-title">
                        {subj.name}
                        {editingSubjectDateId === subj.id ? (
                          <>
                            <input
                              type="date"
                              value={editingSubjectExamDate}
                              onChange={(e) => setEditingSubjectExamDate(e.target.value)}
                              className="edit-topic-input"
                              style={{ marginLeft: 8, marginRight: 8 }}
                            />
                            <button
                              className="save-topic-btn"
                              onClick={async () => {
                                try {
                                  const res = await axios.put(
                                    `http://localhost:8000/api/subjects/${subj.id}`,
                                    { exam_date: editingSubjectExamDate || null },
                                    { headers: { ...authHeaders() } }
                                  );
                                  const updated = res.data;
                                  setSubjects((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
                                } catch (e) {
                                  console.error("Failed to update subject exam date:", e);
                                } finally {
                                  setEditingSubjectDateId(null);
                                  setEditingSubjectExamDate("");
                                }
                              }}
                            >
                              Save
                            </button>
                            <button
                              className="cancel-edit-btn"
                              onClick={() => {
                                setEditingSubjectDateId(null);
                                setEditingSubjectExamDate("");
                              }}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            {subj.exam_date && <span className="subject-exam-date">📅 {subj.exam_date}</span>}
                            <button
                              type="button"
                              className="edit-topic-btn"
                              style={{ marginLeft: 8 }}
                              onClick={() => {
                                setEditingSubjectDateId(subj.id);
                                setEditingSubjectExamDate(subj.exam_date || "");
                              }}
                            >
                              Edit Date
                            </button>
                          </>
                        )}
                      </h4>
                      <ul className="topic-list">
                        {display.map((topic) => (
                          <li key={topic.id}>
                            <div className="topic-left">
                              {editingTopicId === topic.id ? (
                                <input type="text" value={editingTopicName} onChange={(e) => setEditingTopicName(e.target.value)} className="edit-topic-input" />
                              ) : (
                                <span className="topic-name">{topic.name}</span>
                              )}
                            </div>
                            <div className="topic-right">
                              {editingTopicId === topic.id ? (
                                <>
                                  <select value={editingTopicDifficulty} onChange={(e) => setEditingTopicDifficulty(e.target.value)} className="difficulty-select">
                                    <option value="easy">Easy</option>
                                    <option value="medium">Medium</option>
                                    <option value="hard">Hard</option>
                                  </select>
                                  <button className="save-topic-btn" onClick={saveEditTopic}>Save</button>
                                  <button className="cancel-edit-btn" onClick={cancelEditTopic}>Cancel</button>
                                </>
                              ) : (
                                <>
                                  <select
                                    value={(topic.difficulty || "medium").toLowerCase()}
                                    onChange={(e) => updateTopicDifficulty(topic, e.target.value, subj.id)}
                                    className={`difficulty-pill ${String(topic.difficulty || "medium").toLowerCase()}`}
                                  >
                                    <option value="easy">Easy</option>
                                    <option value="medium">Medium</option>
                                    <option value="hard">Hard</option>
                                  </select>
                                  <button className="edit-topic-btn" onClick={() => startEditTopic(topic)}>Edit</button>
                                  <button className="delete-topic-btn" onClick={() => handleDeleteTopic(topic.id, subj.id)}>Delete</button>
                                </>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="right-panel">
            <div className="top-buttons">
              <button className="generate-ai-btn" disabled={isGeneratingSchedule || subjects.length === 0} onClick={handleGenerateSchedule}>
                {isGeneratingSchedule ? "Generating..." : "Generate AI Schedule"}
              </button>
            </div>

            <div className="extract-card">
              <h4>Extract Topics from Files</h4>
              <p>Upload a PDF or image to automatically extract topics</p>
              <div className="subject-selector">
                <label>Select Subject</label>
                <select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)}>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="inline-actions">
                <button className="add-topic-btn" onClick={() => setShowAddTopicForm((s) => !s)}>
                  + Add Topic
                </button>
                <button className="new-subject-btn" onClick={() => setShowNewSubject((s) => !s)}>
                  Create Subject
                </button>
              </div>

              {showAddTopicForm && (
                <div className="add-topic-form">
                  <select value={newTopicSubjectId} onChange={(e) => setNewTopicSubjectId(e.target.value)}>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input value={newTopicName} onChange={(e) => setNewTopicName(e.target.value)} placeholder="e.g. Algebra Basics" />
                  <button
                    className="primary-btn"
                    disabled={isSavingTopic || !newTopicName.trim()}
                    onClick={async () => {
                      if (!user || !newTopicSubjectId || !newTopicName.trim()) return;
                      setIsSavingTopic(true);
                      try {
                        await axios.post(
                          "http://localhost:8000/api/topics/",
                          [
                            {
                              name: newTopicName.trim(),
                              difficulty: "medium",
                              subject_id: newTopicSubjectId,
                              user_id: user.userId,
                            },
                          ],
                          { headers: { ...authHeaders() } }
                        );
                        await fetchTopicsForSubject(newTopicSubjectId);
                        setNewTopicName("");
                        setShowAddTopicForm(false);
                        toast.success("Topic added");
                      } catch (e) {
                        console.error("Failed to add topic:", e);
                        toast.error("Could not add topic");
                      } finally {
                        setIsSavingTopic(false);
                      }
                    }}
                  >
                    Save Topic
                  </button>
                </div>
              )}

              {showNewSubject && (
                <div className="new-subject-form">
                  <input value={newSubjectName} onChange={(e) => setNewSubjectName(e.target.value)} placeholder="e.g. Mathematics" />
                  <input type="date" value={newSubjectExamDate} onChange={(e) => setNewSubjectExamDate(e.target.value)} />
                  <button className="save-subject-btn" disabled={isCreatingSubject || !newSubjectName.trim()} onClick={handleCreateSubject}>
                    Create Subject
                  </button>
                </div>
              )}

              <input className="file-input" type="file" accept=".pdf,image/*" onChange={handleFileChange} />
              <button onClick={handleFileUpload} disabled={!file || isLoading} className="extract-btn">
                {isLoading ? "Processing..." : "Extract with AI"}
              </button>
            </div>

            <div className="ai-estimator-card">
              <h4>AI Difficulty Estimator</h4>
              <p>Our custom ML model analyzes topic complexity and suggests difficulty levels based on:</p>
              <ul>
                <li>Topic keywords & terminology</li>
                <li>Subject domain complexity</li>
                <li>Learning prerequisites</li>
                <li>Historical learning data</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    );
  };

  export default MakeSchedule;