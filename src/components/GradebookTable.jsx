import { useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { GRADE_KINDS } from "../data/subjects";

const SPECIAL_MARKS = ["ПП", "ХВ", "Н", "Зар", "Н/А"];

function getGradeColor(val) {
  if (!val) return "";
  const str = String(val).trim().toUpperCase();
  if (str === "ЗАР") return "gb-cell-high";
  if (str === "Н/А") return "gb-cell-bad";
  if (SPECIAL_MARKS.map((m) => m.toUpperCase()).includes(str)) return "gb-cell-att";
  const num = Number(str);
  if (Number.isNaN(num)) return "";
  if (num >= 10) return "gb-cell-high";
  if (num >= 7) return "gb-cell-mid";
  if (num >= 4) return "gb-cell-low";
  return "gb-cell-bad";
}

function getDaysInMonthKey(monthKey) {
  const [yearStr, monthStr] = String(monthKey || "2026-12").split("-");
  const year = Number(yearStr) || 2026;
  const monthIndex = (Number(monthStr) || 12) - 1;

  const days = [];
  const date = new Date(year, monthIndex, 1);
  while (date.getMonth() === monthIndex) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    days.push({
      iso: `${y}-${m}-${d}`,
      day: date.getDate(),
      weekday: date.toLocaleDateString("uk-UA", { weekday: "short" }),
      isWeekend: date.getDay() === 0 || date.getDay() === 6,
    });
    date.setDate(date.getDate() + 1);
  }
  return days;
}

export default function GradebookTable({
  classCode,
  subject,
  students = [],
  grades = [],
  monthKey = "2026-12",
  onRefresh,
  onDeleteStudent,
  isTeacher = true,
}) {
  const [selectedCell, setSelectedCell] = useState(null);
  const [value, setValue] = useState("10");
  const [kind, setKind] = useState(GRADE_KINDS?.[0] || "Урок");
  const [topic, setTopic] = useState("");
  const [saving, setSaving] = useState(false);

  const [studentToDelete, setStudentToDelete] = useState(null);
  const [deletingStudent, setDeletingStudent] = useState(false);

  const days = useMemo(() => getDaysInMonthKey(monthKey), [monthKey]);

  const gradeMap = useMemo(() => {
    const map = new Map();
    for (const g of grades) {
      if (g.subject === subject) {
        map.set(`${g.student_id}_${g.date}`, g);
      }
    }
    return map;
  }, [grades, subject]);

  const openEditor = (student, dayObj) => {
    if (!isTeacher) return;
    const existing = gradeMap.get(`${student.id}_${dayObj.iso}`);
    setSelectedCell({ student, dayObj, existing });
    setValue(existing ? String(existing.value) : "10");
    setKind(existing?.kind || GRADE_KINDS?.[0] || "Урок");
    setTopic(existing?.topic || "");
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedCell) return;
    setSaving(true);
    try {
      const payload = {
        class_code: classCode,
        student_id: selectedCell.student.id,
        subject,
        date: selectedCell.dayObj.iso,
        value: String(value),
        kind,
        topic: topic.trim(),
      };

      if (selectedCell.existing?.id) {
        const { error } = await supabase
          .from("grades")
          .update(payload)
          .eq("id", selectedCell.existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("grades").insert(payload);
        if (error) throw error;
      }

      setSelectedCell(null);
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert("Помилка збереження: " + (err.message || err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedCell?.existing?.id) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("grades")
        .delete()
        .eq("id", selectedCell.existing.id);
      if (error) throw error;
      setSelectedCell(null);
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert("Помилка видалення: " + (err.message || err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteStudent = async () => {
    if (!studentToDelete || !onDeleteStudent) return;
    setDeletingStudent(true);
    try {
      await onDeleteStudent(studentToDelete);
      setStudentToDelete(null);
    } catch (err) {
      alert("Помилка видалення учня: " + (err.message || err));
    } finally {
      setDeletingStudent(false);
    }
  };

  const calcAverage = (studentId) => {
    let sum = 0;
    let count = 0;
    for (const d of days) {
      const g = gradeMap.get(`${studentId}_${d.iso}`);
      if (!g) continue;
      const num = Number(g.value);
      if (!Number.isNaN(num) && num >= 1 && num <= 12) {
        sum += num;
        count += 1;
      }
    }
    return count > 0 ? (sum / count).toFixed(2) : "—";
  };

  return (
    <div className="gb-wrap">
      <div className="gb-scroll">
        <table className="gb-table">
          <thead>
            <tr>
              <th className="gb-col-num">№</th>
              <th className="gb-col-name">ПІБ учня</th>
              {days.map((d) => (
                <th
                  key={d.iso}
                  className={`gb-col-day ${d.isWeekend ? "gb-weekend-th" : ""}`}
                  title={d.iso}
                >
                  <div className="gb-day-num">{d.day}</div>
                  <div className="gb-day-wd">{d.weekday}</div>
                </th>
              ))}
              <th className="gb-col-avg">Сер. бал</th>
            </tr>
          </thead>
          <tbody>
            {students.length === 0 ? (
              <tr>
                <td colSpan={days.length + 3} className="gb-empty">
                  У цьому класі ще немає учнів.
                </td>
              </tr>
            ) : (
              students.map((st, idx) => (
                <tr key={st.id}>
                  <td className="gb-col-num">{idx + 1}</td>
                  <td
                    className={`gb-col-name ${isTeacher ? "gb-student-clickable" : ""}`}
                    title={isTeacher ? "Клікніть, щоб видалити учня" : undefined}
                    onClick={() => isTeacher && setStudentToDelete(st)}
                  >
                    {st.full_name || st.name}
                  </td>
                  {days.map((d) => {
                    const g = gradeMap.get(`${st.id}_${d.iso}`);
                    const colorClass = g ? getGradeColor(g.value) : "";
                    return (
                      <td
                        key={d.iso}
                        className={`gb-col-day gb-cell ${
                          d.isWeekend ? "gb-weekend" : ""
                        } ${colorClass} ${isTeacher ? "gb-clickable" : ""}`}
                        title={
                          g
                            ? `${g.kind || ""}${g.topic ? " — " + g.topic : ""}`
                            : isTeacher
                            ? "Клікніть, щоб поставити оцінку"
                            : ""
                        }
                        onClick={() => openEditor(st, d)}
                      >
                        {g ? g.value : ""}
                      </td>
                    );
                  })}
                  <td className="gb-col-avg">{calcAverage(st.id)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selectedCell && (
        <div className="gb-modal-backdrop" onClick={() => setSelectedCell(null)}>
          <form
            className="gb-modal gb-modal-compact"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSave}
          >
            <div className="gb-modal-head">
              <h3>{selectedCell.student.full_name || selectedCell.student.name}</h3>
              <span className="gb-date-badge">{selectedCell.dayObj.iso}</span>
            </div>

            <div className="gb-quick-label">Оцінка (1–12)</div>
            <div className="gb-quick-row">
              {[12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                <button
                  type="button"
                  key={n}
                  className={String(value) === String(n) ? "gb-chip active" : "gb-chip"}
                  onClick={() => setValue(String(n))}
                >
                  {n}
                </button>
              ))}
            </div>

            <div className="gb-quick-label">Відвідуваність / статус</div>
            <div className="gb-quick-row">
              {SPECIAL_MARKS.map((m) => (
                <button
                  type="button"
                  key={m}
                  className={
                    String(value) === m ? "gb-chip att active" : "gb-chip att"
                  }
                  onClick={() => setValue(m)}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="gb-compact-fields">
              <select value={kind} onChange={(e) => setKind(e.target.value)}>
                {(GRADE_KINDS || ["Урок"]).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>

              <input
                type="text"
                placeholder="Тема / коментар"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              />
            </div>

            <div className="gb-modal-actions">
              <button type="submit" disabled={saving}>
                {saving ? "Збереження..." : "Зберегти"}
              </button>
              {selectedCell.existing && (
                <button
                  type="button"
                  className="gb-btn-delete"
                  onClick={handleDelete}
                  disabled={saving}
                >
                  Видалити
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                disabled={saving}
              >
                Закрити
              </button>
            </div>
          </form>
        </div>
      )}

      {studentToDelete && (
        <div
          className="gb-modal-backdrop"
          onClick={() => !deletingStudent && setStudentToDelete(null)}
        >
          <div
            className="gb-modal gb-modal-compact"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="gb-modal-head">
              <h3>Видалити учня?</h3>
              <span className="gb-date-badge">{classCode}</span>
            </div>
            <p className="gb-delete-copy">
              Видалити{" "}
              <strong>{studentToDelete.full_name || studentToDelete.name}</strong> та всі
              його оцінки в цьому класі? Дію неможливо скасувати.
            </p>
            <div className="gb-modal-actions">
              <button
                type="button"
                className="gb-btn-delete"
                onClick={handleConfirmDeleteStudent}
                disabled={deletingStudent}
              >
                {deletingStudent ? "Видалення..." : "Видалити"}
              </button>
              <button
                type="button"
                onClick={() => setStudentToDelete(null)}
                disabled={deletingStudent}
              >
                Скасувати
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
