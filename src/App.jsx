import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase";
import { SUBJECTS } from "./data/subjects";
import GradebookTable from "./components/GradebookTable";
import StudentGradeChart from "./components/StudentGradeChart";

const MONTHS = [
  { key: "2026-09", label: "Вересень", color: "#0ea5e9" },
  { key: "2026-10", label: "Жовтень", color: "#f59e0b" },
  { key: "2026-11", label: "Листопад", color: "#8b5cf6" },
  { key: "2026-12", label: "Грудень", color: "#10b981" },
  { key: "2027-01", label: "Січень",   color: "#3b82f6" },
  { key: "2027-02", label: "Лютий",    color: "#6366f1" },
  { key: "2027-03", label: "Березень", color: "#ec4899" },
  { key: "2027-04", label: "Квітень",  color: "#14b8a6" },
  { key: "2027-05", label: "Травень",  color: "#f97316" },

  
];

const SESSION_STORAGE_KEY = "esh_simulator_session_v1";

function buildDefaultSchedule(classCode, teacherSubjects) {
  const days = ["Понеділок", "Вівторок", "Середа", "Четвер", "П’ятниця"];
  const times = [
    "08:30–09:10",
    "09:15–09:55",
    "10:15–10:55",
    "11:00–11:40",
    "12:00–12:40",
    "12:45–13:25",
  ];
  const list = teacherSubjects.length ? teacherSubjects : ["Геометрія"];
  const rows = [];

  list.forEach((subj, i) => {
    rows.push({
      id: `${classCode}_${subj}_1`,
      day: days[i % days.length],
      lessonNum: (i % 5) + 1,
      time: times[i % 5],
      subject: subj,
      classCode,
    });
    rows.push({
      id: `${classCode}_${subj}_2`,
      day: days[(i + 2) % days.length],
      lessonNum: ((i + 2) % 5) + 1,
      time: times[(i + 2) % 5],
      subject: subj,
      classCode,
    });
  });

  return rows;
}

function calcNumericAvg(items) {
  let sum = 0;
  let count = 0;
  for (const g of items) {
    const num = Number(g.value);
    if (!Number.isNaN(num) && num >= 1 && num <= 12) {
      sum += num;
      count += 1;
    }
  }
  return {
    avg: count > 0 ? sum / count : null,
    avgStr: count > 0 ? (sum / count).toFixed(2) : "—",
    predicted: count > 0 ? Math.round(sum / count) : "—",
    count,
  };
}

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [role, setRole] = useState("teacher");
  const [fullName, setFullName] = useState("Козлов Лев Віталійович");
  const [classCode, setClassCode] = useState("ES-2026");
  const [selectedSubjects, setSelectedSubjects] = useState(["Українська мова"]);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  const [profiles, setProfiles] = useState([]);
  const [grades, setGrades] = useState([]);
  const [homeworkRows, setHomeworkRows] = useState([]);
  const [savingHwId, setSavingHwId] = useState(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState("");

  const [teacherTab, setTeacherTab] = useState("journal");
  const [activeSubject, setActiveSubject] = useState("Геометрія");
  const [selectedMonth, setSelectedMonth] = useState("2026-12");

  const [studentSelectedSubject, setStudentSelectedSubject] = useState(null);
  const [activeGradeModal, setActiveGradeModal] = useState(null);

  const [schedule, setSchedule] = useState([]);
  const [hwDrafts, setHwDrafts] = useState({});

  useEffect(() => {
    if (!session || session.role !== "teacher") return;
    setSchedule(buildDefaultSchedule(session.classCode, session.subjects || []));
  }, [session]);

  useEffect(() => {
    if (!schedule.length) return;
    const byKey = new Map(
      homeworkRows.map((r) => [r.lesson_key, r.homework_text])
    );
    const drafts = {};
    schedule.forEach((row) => {
      drafts[row.id] = byKey.get(row.id) ?? "";
    });
    setHwDrafts(drafts);
  }, [schedule, homeworkRows]);

  const students = useMemo(() => {
    const seen = new Set();
    return profiles
      .filter((p) => p.role === "student")
      .filter((p) => {
        const key = (p.full_name || "").trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }, [profiles]);

  const teacherSubjects = useMemo(() => {
    if (session?.role === "teacher") {
      return session.subjects?.length ? session.subjects : SUBJECTS;
    }
    return SUBJECTS;
  }, [session]);

  const loadData = useCallback(async () => {
    if (!session?.classCode) return;
    setLoadingData(true);
    setDataError("");
    try {
      const [
        { data: profilesData, error: profErr },
        { data: gradesData, error: grErr },
        { data: hwData, error: hwErr },
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("*")
          .eq("class_code", session.classCode)
          .order("full_name", { ascending: true }),
        supabase
          .from("grades")
          .select("*")
          .eq("class_code", session.classCode),
        supabase
          .from("homework")
          .select("*")
          .eq("class_code", session.classCode),
      ]);

      if (profErr) throw profErr;
      if (grErr) throw grErr;
      if (hwErr) throw hwErr;

      setProfiles(profilesData || []);
      setGrades(gradesData || []);
      setHomeworkRows(hwData || []);
    } catch (err) {
      setDataError(err.message || "Не вдалося завантажити дані класу.");
    } finally {
      setLoadingData(false);
    }
  }, [session?.classCode]);

  useEffect(() => {
    if (!session) return;
    loadData();
  }, [session, loadData]);

  useEffect(() => {
    if (session?.role === "teacher" && !teacherSubjects.includes(activeSubject)) {
      setActiveSubject(teacherSubjects[0] || SUBJECTS?.[0] || "Геометрія");
    }
  }, [session, teacherSubjects, activeSubject]);

  const saveHomework = async (lesson) => {
    const text = (hwDrafts[lesson.id] || "").trim();
    setSavingHwId(lesson.id);
    try {
      const { error } = await supabase.from("homework").upsert(
        {
          class_code: session.classCode,
          teacher_id: session.id,
          lesson_key: lesson.id,
          day: lesson.day,
          lesson_num: lesson.lessonNum,
          time_slot: lesson.time,
          subject: lesson.subject,
          homework_text: text,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "class_code,lesson_key" }
      );
      if (error) throw error;
      await loadData();
    } catch (err) {
      alert("Помилка збереження ДЗ: " + (err.message || err));
    } finally {
      setSavingHwId(null);
    }
  };

  const toggleSubject = (subj) => {
    setSelectedSubjects((prev) =>
      prev.includes(subj) ? prev.filter((item) => item !== subj) : [...prev, subj]
    );
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError("");

    const cleanName = fullName.trim();
    const cleanCode = classCode.trim().toUpperCase();

    if (!cleanName) {
      setAuthError("Введіть ПІБ.");
      return;
    }
    if (!cleanCode) {
      setAuthError("Введіть код класу.");
      return;
    }
    if (role === "teacher" && selectedSubjects.length === 0) {
      setAuthError("Оберіть хоча б один предмет.");
      return;
    }

    setAuthLoading(true);
    try {
      const { data: existingClass, error: clsFindErr } = await supabase
        .from("classes")
        .select("code")
        .eq("code", cleanCode)
        .maybeSingle();
      if (clsFindErr) throw clsFindErr;

      if (!existingClass) {
        const { error: classErr } = await supabase
          .from("classes")
          .insert({ code: cleanCode });
        if (classErr) throw classErr;
      }

      const { data: existingProfiles, error: findErr } = await supabase
        .from("profiles")
        .select("*")
        .eq("class_code", cleanCode)
        .eq("role", role)
        .eq("full_name", cleanName);
      if (findErr) throw findErr;

      let profile = existingProfiles?.[0];
      const subjectsToSave = role === "teacher" ? selectedSubjects : [];

      if (profile) {
        if (role === "teacher") {
          const { data: updated, error: updErr } = await supabase
            .from("profiles")
            .update({ subjects: subjectsToSave })
            .eq("id", profile.id)
            .select()
            .single();
          if (updErr) throw updErr;
          profile = updated;
        }
      } else {
        const { data: inserted, error: insErr } = await supabase
          .from("profiles")
          .insert({
            class_code: cleanCode,
            role,
            full_name: cleanName,
            subjects: subjectsToSave,
          })
          .select()
          .single();
        if (insErr) throw insErr;
        profile = inserted;
      }

      const nextSession = {
        id: profile.id,
        role: profile.role,
        fullName: profile.full_name,
        classCode: cleanCode,
        subjects: profile.subjects || subjectsToSave,
      };

      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
      setSession(nextSession);
      setStudentSelectedSubject(null);
      setActiveSubject(nextSession.subjects?.[0] || SUBJECTS?.[0] || "Геометрія");
    } catch (err) {
      setAuthError(err.message || "Помилка входу.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    setSession(null);
    setProfiles([]);
    setGrades([]);
    setHomeworkRows([]);
    setStudentSelectedSubject(null);
  };

  const handleDeleteStudent = async (student) => {
    if (!student?.id || !session?.classCode) return;

    const { error: gradesErr } = await supabase
      .from("grades")
      .delete()
      .eq("class_code", session.classCode)
      .eq("student_id", student.id);
    if (gradesErr) throw gradesErr;

    const { error: profileErr } = await supabase
      .from("profiles")
      .delete()
      .eq("id", student.id)
      .eq("class_code", session.classCode);
    if (profileErr) throw profileErr;

    await loadData();
  };

  const studentAllGrades = useMemo(() => {
    if (!session || session.role !== "student") return [];
    return grades.filter((g) => g.student_id === session.id);
  }, [grades, session]);

  const studentSubjectSummaries = useMemo(() => {
    return SUBJECTS.map((subj) => {
      const subjGrades = studentAllGrades.filter((g) => g.subject === subj);
      const stats = calcNumericAvg(subjGrades);
      return { subject: subj, ...stats };
    });
  }, [studentAllGrades]);

  const studentSubjectMonthGrades = useMemo(() => {
    if (!studentSelectedSubject) return [];
    return studentAllGrades
      .filter(
        (g) =>
          g.subject === studentSelectedSubject &&
          String(g.date || "").startsWith(selectedMonth)
      )
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }, [studentAllGrades, studentSelectedSubject, selectedMonth]);

  const studentSelectedStats = useMemo(() => {
    if (!studentSelectedSubject) return null;
    const allForSubj = studentAllGrades.filter(
      (g) => g.subject === studentSelectedSubject
    );
    return calcNumericAvg(allForSubj);
  }, [studentAllGrades, studentSelectedSubject]);

  if (!session) {
    return (
      <div className="auth-wrap">
        <h1>Єдина Школа — Симулятор (Вхід)</h1>

        <div className="role-switch">
          <button
            type="button"
            className={role === "teacher" ? "active" : ""}
            onClick={() => setRole("teacher")}
          >
            Я Вчитель
          </button>
          <button
            type="button"
            className={role === "student" ? "active" : ""}
            onClick={() => setRole("student")}
          >
            Я Учень
          </button>
        </div>

        <form onSubmit={handleLogin}>
          <input
            type="text"
            placeholder="ПІБ"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          <input
            type="text"
            placeholder="Код класу (наприклад, ES-2026)"
            value={classCode}
            onChange={(e) => setClassCode(e.target.value)}
          />

          {role === "teacher" && (
            <div className="subjects-box">
              <h3>Оберіть предмети вчителя:</h3>
              <div className="subjects-grid">
                {SUBJECTS.map((subj) => (
                  <label key={subj}>
                    <input
                      type="checkbox"
                      checked={selectedSubjects.includes(subj)}
                      onChange={() => toggleSubject(subj)}
                    />
                    <span>{subj}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {authError && <p className="error-text">Помилка входу: {authError}</p>}

          <button type="submit" disabled={authLoading}>
            {authLoading ? "Вхід..." : "Увійти до класу"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="app-wrap">
      <header className="top-bar">
        <div>
          <strong>{session.fullName}</strong> (
          {session.role === "teacher" ? "Вчитель" : "Учень"}) · Клас:{" "}
          <code>{session.classCode}</code>
        </div>
        <button type="button" onClick={handleLogout}>
          Вийти
        </button>
      </header>

      {dataError && <p className="error-text">{dataError}</p>}

      {session.role === "teacher" ? (
        <>
          <div className="teacher-mode-tabs">
            <button
              type="button"
              className={teacherTab === "journal" ? "active" : ""}
              onClick={() => setTeacherTab("journal")}
            >
              Електронний журнал
            </button>
            <button
              type="button"
              className={teacherTab === "schedule" ? "active" : ""}
              onClick={() => setTeacherTab("schedule")}
            >
              Розклад і ДЗ
            </button>
          </div>

          {teacherTab === "journal" ? (
            <>
              <div className="subject-tabs">
                {teacherSubjects.map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    className={activeSubject === subj ? "active" : ""}
                    onClick={() => setActiveSubject(subj)}
                  >
                    {subj}
                  </button>
                ))}
              </div>

              <h2>Електронний журнал — {activeSubject}</h2>

              <div className="month-tabs">
                {MONTHS.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    className={
                      selectedMonth === m.key ? "month-pill active" : "month-pill"
                    }
                    style={{ "--m-color": m.color }}
                    onClick={() => setSelectedMonth(m.key)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {loadingData ? (
                <p>Завантаження журналу...</p>
              ) : (
                <GradebookTable
                  classCode={session.classCode}
                  subject={activeSubject}
                  students={students}
                  grades={grades}
                  monthKey={selectedMonth}
                  onRefresh={loadData}
                  onDeleteStudent={handleDeleteStudent}
                  isTeacher={true}
                />
              )}
            </>
          ) : (
            <div className="schedule-wrap">
              <h2>Розклад уроків та домашні завдання</h2>
              <div className="schedule-grid">
                {schedule.map((row) => {
                  const savedHw =
                    homeworkRows.find((h) => h.lesson_key === row.id)
                      ?.homework_text || "";
                  return (
                    <div key={row.id} className="schedule-card">
                      <div className="schedule-head">
                        <span className="schedule-day">
                          {row.day} · {row.lessonNum} урок ({row.time})
                        </span>
                        <span className="schedule-class">Клас: {row.classCode}</span>
                      </div>
                      <h3>{row.subject}</h3>
                      <textarea
                        placeholder="Введіть домашнє завдання для цього уроку..."
                        value={hwDrafts[row.id] ?? ""}
                        onChange={(e) =>
                          setHwDrafts((prev) => ({
                            ...prev,
                            [row.id]: e.target.value,
                          }))
                        }
                      />
                      <div className="schedule-actions">
                        <button
                          type="button"
                          disabled={savingHwId === row.id}
                          onClick={() => saveHomework(row)}
                        >
                          {savingHwId === row.id ? "Збереження..." : "Зберегти ДЗ"}
                        </button>
                        {savedHw && (
                          <span className="hw-saved-badge">ДЗ збережено</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {!studentSelectedSubject ? (
            <>
              <h2>Усі предмети та середній бал</h2>
              {loadingData ? (
                <p>Завантаження оцінок...</p>
              ) : (
                <div className="subjects-overview-grid">
                  {studentSubjectSummaries.map((item) => (
                    <button
                      key={item.subject}
                      type="button"
                      className="subj-overview-card"
                      onClick={() => setStudentSelectedSubject(item.subject)}
                    >
                      <span className="subj-overview-name">{item.subject}</span>
                      <div className="subj-overview-meta">
                        <span className="subj-overview-avg">{item.avgStr}</span>
                        <small>{item.count} оцінок</small>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="student-subj-header">
                <button
                  type="button"
                  className="back-btn"
                  onClick={() => setStudentSelectedSubject(null)}
                >
                  ← До всіх предметів
                </button>
                <h2>{studentSelectedSubject}</h2>
              </div>

              <div className="student-kpi-row">
                <div className="kpi-card">
                  <span>Середній загальний</span>
                  <strong>{studentSelectedStats?.avgStr ?? "—"}</strong>
                </div>
                <div className="kpi-card">
                  <span>Передбачуваний бал</span>
                  <strong>{studentSelectedStats?.predicted ?? "—"}</strong>
                </div>
                <div className="kpi-card">
                  <span>Усього оцінок</span>
                  <strong>{studentSelectedStats?.count ?? 0}</strong>
                </div>
              </div>

              <div className="month-tabs">
                {MONTHS.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    className={
                      selectedMonth === m.key ? "month-pill active" : "month-pill"
                    }
                    style={{ "--m-color": m.color }}
                    onClick={() => setSelectedMonth(m.key)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {(() => {
                const hwForSubject = homeworkRows.filter(
                  (h) => h.subject === studentSelectedSubject && h.homework_text
                );
                if (!hwForSubject.length) return null;
                return (
                  <div className="sg-chart-card">
                    <h3>Домашнє завдання</h3>
                    {hwForSubject.map((h) => (
                      <p key={h.id}>
                        <strong>
                          {h.day} ({h.time_slot}):
                        </strong>{" "}
                        {h.homework_text}
                      </p>
                    ))}
                  </div>
                );
              })()}

              <StudentGradeChart
                grades={studentSubjectMonthGrades}
                subject={studentSelectedSubject}
                monthKey={selectedMonth}
                onSelectGrade={(g) => setActiveGradeModal(g)}
              />

              {studentSubjectMonthGrades.length === 0 ? (
                <p>За обраний місяць оцінок ще немає.</p>
              ) : (
                <div className="student-grades-list">
                  {studentSubjectMonthGrades.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      className="grade-card"
                      onClick={() => setActiveGradeModal(g)}
                    >
                      <strong>{g.value}</strong>
                      <span>{g.date}</span>
                      <small>{g.kind || "Урок"}</small>
                    </button>
                  ))}
                </div>
              )}

              {activeGradeModal && (
                <div
                  className="gb-modal-backdrop"
                  onClick={() => setActiveGradeModal(null)}
                >
                  <div className="gb-modal" onClick={(e) => e.stopPropagation()}>
                    <h3>
                      {studentSelectedSubject} · {activeGradeModal.date}
                    </h3>
                    <p>
                      <strong>Оцінка:</strong> {activeGradeModal.value}
                    </p>
                    <p>
                      <strong>Тип:</strong> {activeGradeModal.kind || "—"}
                    </p>
                    <p>
                      <strong>Тема:</strong> {activeGradeModal.topic || "Не вказано"}
                    </p>
                    <button type="button" onClick={() => setActiveGradeModal(null)}>
                      Закрити
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
