import { useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import ErrorMessage from "../../components/ErrorMessage";
import Loading from "../../components/Loading";
import SuccessMessage from "../../components/SuccessMessage";
import { useAuth } from "../../context/AuthContext";
import {
  bookMeeting,
  entityId,
  getErrorMessage,
  getMentors,
  getMyStudentProfile,
  getPayload,
  userName
} from "../../services/api";

const getNowLocalISO = () => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
};

export default function BookMeeting() {
  const { user } = useAuth();
  const [mentors, setMentors] = useState([]);
  const [student, setStudent] = useState(null);
  const [form, setForm] = useState({ mentor: "", date: "", agenda: "", mode: "IN_PERSON", slotId: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = async () => {
    const [studentResponse, mentorsResponse] = await Promise.all([
      getMyStudentProfile(),
      getMentors()
    ]);
    const foundStudent = getPayload(studentResponse);
    const mentorList = getPayload(mentorsResponse) || [];
    setStudent(foundStudent || null);
    setMentors(mentorList);

    const assignedMentorId = entityId(foundStudent?.mentor);
    setForm((prev) => ({
      ...prev,
      mentor: assignedMentorId || prev.mentor || mentorList[0]?._id || ""
    }));
  };

  useEffect(() => {
    load()
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [user.id]);

  const assignedMentorId = entityId(student?.mentor);
  const selectedMentor = mentors.find((m) => m._id === form.mentor) || student?.mentor;
  const availableSlots = (selectedMentor?.slots || []).filter((s) => s.status === "AVAILABLE");

  const handleSelectSlot = (slot) => {
    setError("");
    setSuccess("");
    const isoLocal = `${slot.date}T${slot.startTime || "10:00"}`;
    setForm((prev) => ({
      ...prev,
      date: isoLocal,
      slotId: slot._id
    }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!student?._id) {
      setError("Student profile not found. Meeting booking needs a Student document.");
      return;
    }
    setSaving(true);
    try {
      await bookMeeting({
        mentor: form.mentor,
        student: student._id,
        date: new Date(form.date).toISOString(),
        agenda: form.agenda,
        mode: form.mode,
        slotId: form.slotId || undefined,
        status: "scheduled"
      });
      setSuccess("Meeting booked successfully (atomic concurrency lock verified).");
      setForm({ mentor: form.mentor, date: "", agenda: "", mode: "IN_PERSON", slotId: "" });
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading />;
  return (
    <section>
      <div className="page-header"><div><p className="eyebrow">Student</p><h2>Book Meeting</h2></div></div>
      <ErrorMessage message={error} />
      <SuccessMessage message={success} />
      {!student ? <EmptyState title="Student profile not found" message="Booking requires a Student document linked to your user account." /> : (
        <div className="split-grid">
          <form className="form panel-form" onSubmit={submit}>
            <label>Assigned Faculty Mentor
              <select
                value={form.mentor}
                onChange={(e) => {
                  setError("");
                  setForm({ ...form, mentor: e.target.value, slotId: "" });
                }}
                disabled={Boolean(assignedMentorId)}
                required
              >
                {mentors.map((mentor) => (
                  <option key={mentor._id} value={mentor._id}>
                    {userName(mentor)} · {mentor.department || "Department not set"}
                  </option>
                ))}
              </select>
            </label>
            <label>Consultation Mode
              <select
                value={form.mode}
                onChange={(e) => {
                  setError("");
                  setForm({ ...form, mode: e.target.value });
                }}
              >
                <option value="IN_PERSON">In-Person (Faculty Cabin)</option>
                <option value="ONLINE">Online (Google Meet / Zoom)</option>
              </select>
            </label>
            <label>Date and Time
              <input
                type="datetime-local"
                min={getNowLocalISO()}
                value={form.date}
                onChange={(e) => {
                  setError("");
                  setForm({ ...form, date: e.target.value, slotId: "" });
                }}
                required
              />
            </label>
            <label>Discussion Agenda
              <textarea
                placeholder="Describe the academic, research, or project topics you wish to discuss..."
                value={form.agenda}
                onChange={(e) => {
                  setError("");
                  setForm({ ...form, agenda: e.target.value });
                }}
                rows="4"
                required
              />
            </label>
            <button type="submit" className="button" disabled={saving || mentors.length === 0}>
              {saving ? "Booking..." : "Book Meeting"}
            </button>
          </form>

          <div className="detail-card">
            <h3>Mentor Availability</h3>
            <p className="muted">
              <strong>{userName(selectedMentor)}:</strong> {selectedMentor?.availability || "No general hours listed"}
            </p>
            <p className="muted">
              <strong>Venue:</strong> {selectedMentor?.officeLocation || "CSED Block"}
            </p>
            {availableSlots.length > 0 ? (
              <div>
                <p className="eyebrow" style={{ marginBottom: "10px" }}>Quick-Select Published Slots</p>
                <div style={{ display: "grid", gap: "8px" }}>
                  {availableSlots.map((slot) => (
                    <button
                      key={slot._id}
                      type="button"
                      className="button button-secondary button-small"
                      style={{
                        justifyContent: "space-between",
                        borderColor: form.slotId === slot._id ? "var(--primary)" : undefined
                      }}
                      onClick={() => handleSelectSlot(slot)}
                    >
                      <span>{slot.date} · {slot.startTime} – {slot.endTime}</span>
                      <span>{slot.venue || "Cabin"}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="muted">No unreserved discrete slots currently listed. You may select a custom date and time during general office hours.</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
