import React, { useState, useEffect } from "react";
import axios from "axios";
import { useAuth } from "../contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import "./MakeSchedule.css";

const MakeSchedule = () => {
  const [topics, setTopics] = useState([]);
  const [file, setFile] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState("");
  // Map of subjectId -> array of topics
  const [topicsBySubject, setTopicsBySubject] = useState({});
  const [difficultyFilter, setDifficultyFilter] = useState("all"); // all|easy|medium|hard
  // Inline subject exam date editing
  const [editingSubjectDateId, setEditingSubjectDateId] = useState(null);
  const [editingSubjectExamDate, setEditingSubjectExamDate] = useState("");
  // Inline new-subject UI state
  const [showNewSubject, setShowNewSubject] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState("");
  const [newSubjectExamDate, setNewSubjectExamDate] = useState("");
  const [isCreatingSubject, setIsCreatingSubject] = useState(false);
  // Add Topic (manual) UI state
  const [showAddTopicForm, setShowAddTopicForm] = useState(false);
  const [newTopicSubjectId, setNewTopicSubjectId] = useState("");
  const [newTopicName, setNewTopicName] = useState("");
  const [isSavingTopic, setIsSavingTopic] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const [profilePrefs, setProfilePrefs] = useState(null);

  // Fallback auth header builder in case axios default header isn't set yet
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

  const fetchTopicsForSubject = async (subjectId) => {
    if (!user || !subjectId) return;
    try {
      const response = await axios.get(
        `http://localhost:8000/api/topics/subject/${subjectId}?user_id=${user.userId}`,
        { headers: { ...authHeaders() } }
      );
      const list = response.data || [];
      setTopics(list); // keep for backwards compatibility
      setTopicsBySubject((prev) => ({ ...prev, [subjectId]: list }));
    } catch (error) {
      console.error("Error fetching topics:", error);
      setTopics([]); // Clear topics on error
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
          // Load profile preferences for schedule generation defaults
          try {
            const p = await axios.get(`http://localhost:8000/api/profile/${user.userId}`, { headers: { ...authHeaders() } });
            setProfilePrefs(p.data?.preferences || null);
          } catch (e) {
            // non-fatal
          }
          const response = await axios.get(
            `http://localhost:8000/api/subjects/?user_id=${user.userId}`,
            { headers: { ...authHeaders() } }
          );
          setSubjects(response.data);
          if (response.data.length > 0) {
            setSelectedSubject(response.data[0].id);
          }
          // Populate topics for all subjects
          await fetchAllTopicsForSubjects(response.data);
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
      // Keep add-topic subject selector in sync with current selection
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
      // Update local list and select it
      setSubjects((prev) => [created, ...prev]);
      setSelectedSubject(created.id);
      // Reset form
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
      const { text } = ocrResponse.data;
      const difficultyResponse = await axios.post(
        "http://localhost:8000/api/ml/estimate-difficulty",
        { text },
        { headers: { ...authHeaders() } }
      );
  const { topics: estimatedTopics } = difficultyResponse.data;

      // Prepare topics for the new endpoint
      const topicsToCreate = estimatedTopics.map(topic => ({
        name: topic.name,
        difficulty: (topic.difficulty || "medium").toLowerCase(),
        // Keep subject_id as string to align with backend subjects
        subject_id: selectedSubject,
        user_id: user.userId
      }));

      // Save topics to the backend
      await axios.post(
        "http://localhost:8000/api/topics/",
        topicsToCreate,
        { headers: { ...authHeaders() } }
      );

      // Refetch topics for the current subject to update the list
      fetchTopicsForSubject(selectedSubject);

    } catch (error) {
      console.error("Error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteTopic = async (topicId, subjectId) => {
    if (!user || !topicId) return;
    try {
      await axios.delete(
        `http://localhost:8000/api/topics/${topicId}?user_id=${user.userId}`,
        { headers: { ...authHeaders() } }
      );
      // Optimistic update: remove from local state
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
      // Update in topicsBySubject as well
      const subjId = updated.subject_id;
      setTopicsBySubject((prev) => {
        const copy = { ...prev };
        const list = (copy[subjId] || []).map((t) => (t.id === updated.id ? updated : t));
        copy[subjId] = list;
        return copy;
      });
      // Extra safety: re-fetch the subject's topics to ensure UI reflects latest difficulty
      await fetchTopicsForSubject(updated.subject_id);
      cancelEditTopic();
    } catch (err) {
      console.error("Failed to update topic:", err);
    }
  };

  // Inline difficulty updater to make selection persist immediately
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
      // Extra safety: re-fetch the subject's topics to ensure UI reflects latest difficulty
      await fetchTopicsForSubject(subjectId);
    } catch (e) {
      console.error("Failed to update difficulty:", e);
    }
  };

  return (
    <div className="make-schedule-container">
      <h2 className="page-title">Make Study Schedule</h2>

      <div className="make-schedule-layout">
        {/* Left side: Study Topics */}
        <div className="study-topics-card">
          <div className="card-header">
            <h3>Your Study Topics</h3>
            <span className="topic-count">{
              Object.values(topicsBySubject).reduce((sum, arr) => sum + (arr ? arr.length : 0), 0)
            } topics</span>
          </div>
          <div className="card-body">
            {/* Filters */}
            <div className="topics-filter-bar">
              <div className="filter-group">
                <label>Difficulty:</label>
                <select
                  value={difficultyFilter}
                  onChange={(e) => setDifficultyFilter(e.target.value)}
                >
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
                const subjTopics = (topicsBySubject[subj.id] || []);
                // Apply filter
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
                        {subj.exam_date && (
                          <span className="subject-exam-date">📅 {subj.exam_date}</span>
                        )}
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
                          {/* Subject label is redundant here since we group; keep name only */}
                          {editingTopicId === topic.id ? (
                            <input
                              className="edit-topic-input"
                              type="text"
                              value={editingTopicName}
                              onChange={(e) => setEditingTopicName(e.target.value)}
                            />
                          ) : (
                            <>
                              <span className="topic-name">{topic.name}</span>
                              {topic.difficulty && (
                                <span className={`topic-difficulty badge-${(topic.difficulty || '').toLowerCase()}`}>
                                  {(topic.difficulty || '').charAt(0).toUpperCase() + (topic.difficulty || '').slice(1).toLowerCase()}
                                </span>
                              )}
                              {/* Topic-level exam date removed; subject header shows date */}
                            </>
                          )}
                        </div>
                        <div className="topic-actions">
                          {editingTopicId === topic.id ? (
                            <>
                              <select
                                className="edit-topic-input"
                                value={editingTopicDifficulty}
                                onChange={(e) => updateTopicDifficulty(topic, e.target.value, subj.id)}
                                style={{ marginRight: 8 }}
                              >
                                <option value="easy">Easy</option>
                                <option value="medium">Medium</option>
                                <option value="hard">Hard</option>
                              </select>
                              <button className="save-topic-btn" onClick={saveEditTopic}>Save</button>
                              <button className="cancel-edit-btn" onClick={cancelEditTopic}>Cancel</button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="edit-topic-btn"
                                onClick={() => startEditTopic(topic)}
                                title="Edit topic"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="delete-topic-btn"
                                onClick={() => handleDeleteTopic(topic.id, subj.id)}
                                title="Delete topic"
                              >
                                ✕
                              </button>
                            </>
                          )}
                        </div>
                      </li>
                    ))}
                    {display.length === 0 && (
                      <li className="topic-empty">No topics yet for this subject.</li>
                    )}
                  </ul>
                </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right side: Upload & AI Tools */}
        <div className="ai-tools-section">
          <div className="top-buttons">
            <button className="add-topic-btn" onClick={() => setShowAddTopicForm((s) => !s)}>
              {showAddTopicForm ? "Close" : "+ Add Topic"}
            </button>
            <button className="generate-ai-btn" onClick={async () => {
              if (!user) return;
              try {
                const payload = {
                  user_id: user.userId,
                  start_hour: profilePrefs?.start_hour ?? 18,
                  session_minutes: profilePrefs?.session_minutes ?? 60,
                  skip_weekends: !!(profilePrefs?.skip_weekends),
                  max_sessions_per_day: profilePrefs?.max_sessions_per_day ?? undefined,
                };
                await axios.post(
                  "http://localhost:8000/api/schedule/generate",
                  payload,
                  { headers: { ...authHeaders() } }
                );
                // Navigate to view schedule after generation
                navigate("/view-schedule");
              } catch (e) {
                console.error("Failed to generate schedule:", e);
                // Navigate anyway so user can inspect calendar / errors
                navigate("/view-schedule");
              }
            }}>⚡ Generate AI Schedule</button>
          </div>

          {showAddTopicForm && (
            <div className="add-topic-form">
              <select
                value={newTopicSubjectId}
                onChange={(e) => setNewTopicSubjectId(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Topic name (e.g., Matrix Operations)"
                value={newTopicName}
                onChange={(e) => setNewTopicName(e.target.value)}
              />
              <button
                type="button"
                className="save-subject-btn"
                disabled={isSavingTopic || !newTopicName.trim() || !newTopicSubjectId}
                onClick={async () => {
                  if (!user) return;
                  setIsSavingTopic(true);
                  try {
                    // Auto-estimate difficulty for the manual topic name
                    let difficulty = "medium";
                    try {
                      const est = await axios.post(
                        "http://localhost:8000/api/ml/estimate-difficulty",
                        { text: newTopicName.trim() },
                        { headers: { ...authHeaders() } }
                      );
                      const arr = est?.data?.topics || [];
                      if (Array.isArray(arr) && arr.length > 0 && arr[0]?.difficulty) {
                        difficulty = String(arr[0].difficulty).toLowerCase();
                      }
                    } catch (e) {
                      // ignore and fallback to medium
                    }
                    const payload = [{
                      name: newTopicName.trim(),
                      subject_id: newTopicSubjectId,
                      user_id: user.userId,
                      difficulty,
                    }];
                    const res = await axios.post(
                      "http://localhost:8000/api/topics/",
                      payload,
                      { headers: { ...authHeaders() } }
                    );
                    const created = Array.isArray(res.data) ? res.data[0] : res.data;
                    // Update mapping for chosen subject
                    setTopicsBySubject((prev) => {
                      const copy = { ...prev };
                      const list = copy[newTopicSubjectId] ? [...copy[newTopicSubjectId]] : [];
                      list.unshift(created);
                      copy[newTopicSubjectId] = list;
                      return copy;
                    });
                    // If currently viewing that subject, keep local list in sync
                    if (selectedSubject === newTopicSubjectId) {
                      setTopics((prev) => [created, ...(prev || [])]);
                    }
                    // Reset form
                    setNewTopicName("");
                    setShowAddTopicForm(false);
                  } catch (e) {
                    console.error("Failed to add topic:", e);
                  } finally {
                    setIsSavingTopic(false);
                  }
                }}
              >
                {isSavingTopic ? "Saving..." : "Save Topic"}
              </button>
            </div>
          )}

          <div className="extract-card">
            <h4>📄 Extract Topics from Files</h4>
            <p>Upload a PDF or image to automatically extract topics</p>
            
            <div className="subject-selector">
              <label htmlFor="subject-select">Select Subject:</label>
              <select 
                id="subject-select" 
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
              >
                {subjects.length > 0 ? (
                  subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))
                ) : (
                  <option>Please create a subject first</option>
                )}
              </select>
              <button
                type="button"
                className="new-subject-btn"
                onClick={() => setShowNewSubject((s) => !s)}
              >
                + New Subject
              </button>
            </div>

            {showNewSubject && (
              <div className="new-subject-form">
                <input
                  type="text"
                  placeholder="Subject name (e.g., Physics)"
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                />
                <input
                  type="date"
                  placeholder="Exam Date"
                  value={newSubjectExamDate}
                  onChange={(e) => setNewSubjectExamDate(e.target.value)}
                />
                <button
                  type="button"
                  className="save-subject-btn"
                  disabled={isCreatingSubject || !newSubjectName.trim()}
                  onClick={handleCreateSubject}
                >
                  {isCreatingSubject ? "Saving..." : "Save Subject"}
                </button>
              </div>
            )}

            <input type="file" onChange={handleFileChange} className="file-input" />
            <button onClick={handleFileUpload} disabled={isLoading || !file || !selectedSubject} className="extract-btn">
              {isLoading ? "Extracting..." : "Extract with AI"}
            </button>
          </div>

          <div className="ai-estimator-card">
            <h4>AI Difficulty Estimator</h4>
            <p>
              Our custom ML model analyzes topic complexity and suggests difficulty levels based on:
            </p>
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
