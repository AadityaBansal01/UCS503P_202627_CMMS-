import { useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import ErrorMessage from "../../components/ErrorMessage";
import Loading from "../../components/Loading";
import SuccessMessage from "../../components/SuccessMessage";
import { useAuth } from "../../context/AuthContext";
import {
  addNote,
  cancelMeeting,
  formatDateTime,
  getErrorMessage,
  getMeetings,
  getMyMentorProfile,
  getNotes,
  getPayload,
  updateMeetingStatus,
  userName
} from "../../services/api";

export default function FacultyMeetings() {
  const { user } = useAuth();
  const [mentorId, setMentorId] = useState("");
  const [meetings, setMeetings] = useState([]);
  const [notesByMeeting, setNotesByMeeting] = useState({});
  const [noteDrafts, setNoteDrafts] = useState({});
  const [actionDrafts, setActionDrafts] = useState({});
  const [busyId, setBusyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = async () => {
    const [mentorRes, meetingResponse, notesResponse] = await Promise.all([
      getMyMentorProfile(),
      getMeetings(),
      getNotes()
    ]);
    const mentor = getPayload(mentorRes);
    const facultyMeetings = getPayload(meetingResponse) || [];
    const allNotes = getPayload(notesResponse) || [];

    const groupedNotes = {};
    for (const note of allNotes) {
      const mId = note.meetingId?._id || note.meetingId;
      if (!mId) continue;
      if (!groupedNotes[mId]) groupedNotes[mId] = [];
      groupedNotes[mId].push(note);
    }

    setMentorId(mentor?._id || "");
    setMeetings(facultyMeetings);
    setNotesByMeeting(groupedNotes);
  };

  useEffect(() => {
    load().catch((err) => setError(getErrorMessage(err))).finally(() => setLoading(false));
  }, [user.id]);

  const recordAuditNote = async (meetingId, markCompleted = true) => {
    const content = (noteDrafts[meetingId] || "").trim();
    if (!content) {
      setError("Please enter note summary content before saving to the audit trail.");
      return;
    }
    setError("");
    setSuccess("");
    setBusyId(meetingId);
    try {
      const actionItems = (actionDrafts[meetingId] || "")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      await addNote({ meetingId, content, actionItems, markCompleted });
      setNoteDrafts((prev) => ({ ...prev, [meetingId]: "" }));
      setActionDrafts((prev) => ({ ...prev, [meetingId]: "" }));
      setSuccess(
        markCompleted
          ? "Immutable audit note recorded and meeting marked completed."
          : "Immutable audit note appended to meeting history."
      );
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId("");
    }
  };

  const markStatus = async (meetingId, status) => {
    setError("");
    setSuccess("");
    setBusyId(meetingId);
    try {
      await updateMeetingStatus(meetingId, status);
      setSuccess(`Meeting marked as ${status}.`);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId("");
    }
  };

  const cancel = async (meetingId) => {
    setError("");
    setSuccess("");
    setBusyId(meetingId);
    try {
      await cancelMeeting(meetingId);
      setSuccess("Meeting cancelled and slot released to AVAILABLE.");
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId("");
    }
  };

  if (loading) return <Loading />;
  return (
    <section>
      <div className="page-header"><div><p className="eyebrow">Faculty</p><h2>Meetings & Immutable Session Audit Logs</h2></div></div>
      <ErrorMessage message={error} />
      <SuccessMessage message={success} />
      {!mentorId ? <EmptyState title="Mentor profile not found" message="Meetings require a Mentor document linked to your user account." /> : meetings.length === 0 ? <EmptyState title="No meetings found" message="Student bookings will appear here." /> : (
        <div className="meeting-list">
          {meetings.map((meeting) => {
            const meetingNotes = notesByMeeting[meeting._id] || [];
            const isBusy = busyId === meeting._id;
            return (
              <article className="meeting-card" key={meeting._id}>
                <div>
                  <strong>{formatDateTime(meeting.date)}</strong>
                  <span className={`status ${meeting.status}`}>{meeting.status}</span>
                </div>
                <p><b>Student:</b> {userName(meeting.student)}</p>
                <p><b>Agenda:</b> {meeting.agenda || "N/A"} · <b>Mode:</b> {meeting.mode || "IN_PERSON"} · <b>Venue:</b> {meeting.venue || "CSED Block"}</p>

                {meetingNotes.length > 0 && (
                  <div style={{ background: "var(--surface-strong)", padding: "12px 14px", borderRadius: "6px" }}>
                    <p className="eyebrow" style={{ marginBottom: "6px" }}>Immutable Audit Trail ({meetingNotes.length})</p>
                    {meetingNotes.map((n) => (
                      <div key={n._id} className="note-item" style={{ paddingTop: "8px", marginTop: "8px" }}>
                        <p>{n.content}</p>
                        {Array.isArray(n.actionItems) && n.actionItems.length > 0 && (
                          <ul style={{ margin: "4px 0", paddingLeft: "18px", fontSize: "0.88rem" }}>
                            {n.actionItems.map((item, idx) => <li key={idx}>{item}</li>)}
                          </ul>
                        )}
                        <span>Locked {formatDateTime(n.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid-form" style={{ display: "grid", gap: "12px" }}>
                  <label>
                    Append Immutable Discussion Summary
                    <textarea
                      rows="2"
                      placeholder="Enter post-meeting discussion summary..."
                      value={noteDrafts[meeting._id] || ""}
                      onChange={(e) => {
                        setError("");
                        setNoteDrafts({ ...noteDrafts, [meeting._id]: e.target.value });
                      }}
                    />
                  </label>
                  <label>
                    Action Items (one per line, optional)
                    <textarea
                      rows="2"
                      placeholder="e.g. Complete verification suite"
                      value={actionDrafts[meeting._id] || ""}
                      onChange={(e) => {
                        setError("");
                        setActionDrafts({ ...actionDrafts, [meeting._id]: e.target.value });
                      }}
                    />
                  </label>
                </div>

                <div className="button-row">
                  <button
                    type="button"
                    className="button"
                    disabled={isBusy}
                    onClick={() => recordAuditNote(meeting._id, true)}
                  >
                    {isBusy ? "Saving..." : "Record Audit Note & Complete"}
                  </button>
                  {meeting.status !== "cancelled" && (
                    <button
                      type="button"
                      className="button button-danger"
                      disabled={isBusy}
                      onClick={() => cancel(meeting._id)}
                    >
                      Cancel Meeting
                    </button>
                  )}
                  {meeting.status === "cancelled" && (
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={isBusy}
                      onClick={() => markStatus(meeting._id, "scheduled")}
                    >
                      Re-open Meeting
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
