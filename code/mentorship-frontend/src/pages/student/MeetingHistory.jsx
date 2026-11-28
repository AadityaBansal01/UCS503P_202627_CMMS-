import { useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import ErrorMessage from "../../components/ErrorMessage";
import Loading from "../../components/Loading";
import Modal from "../../components/Modal";
import SuccessMessage from "../../components/SuccessMessage";
import { useAuth } from "../../context/AuthContext";
import {
  cancelMeeting,
  entityId,
  formatDateTime,
  getErrorMessage,
  getFeedback,
  getPayload,
  getStudentMeetings,
  getStudents,
  submitFeedback,
  userName
} from "../../services/api";

export default function MeetingHistory() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [student, setStudent] = useState(null);
  const [meetings, setMeetings] = useState([]);
  const [feedbackMap, setFeedbackMap] = useState({});
  const [ratingModal, setRatingModal] = useState(null);
  const [ratingForm, setRatingForm] = useState({ rating: 5, comment: "" });
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    const [studentsRes, feedbackRes] = await Promise.all([getStudents(), getFeedback()]);
    const students = getPayload(studentsRes);
    const foundStudent = students.find((item) => entityId(item.user) === user.id);
    setStudent(foundStudent || null);

    const allFeedback = getPayload(feedbackRes);
    const fMap = {};
    for (const fb of allFeedback) {
      fMap[entityId(fb.meeting)] = fb;
    }
    setFeedbackMap(fMap);

    if (foundStudent?._id) {
      setMeetings(getPayload(await getStudentMeetings(foundStudent._id)));
    }
  };

  useEffect(() => {
    load()
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [user.id]);

  const handleCancel = async (meetingId) => {
    setError("");
    setSuccess("");
    try {
      await cancelMeeting(meetingId, { enforceTwoHourRule: true });
      setSuccess("Meeting cancelled successfully.");
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    if (!ratingModal) return;
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      await submitFeedback({
        meeting: ratingModal._id,
        student: student?._id,
        rating: Number(ratingForm.rating),
        comment: ratingForm.comment
      });
      setSuccess("5-star session feedback submitted successfully.");
      setRatingModal(null);
      setRatingForm({ rating: 5, comment: "" });
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Loading />;
  return (
    <section>
      <div className="page-header"><div><p className="eyebrow">Student</p><h2>Meeting History & Session Feedback</h2></div></div>
      <ErrorMessage message={error} />
      <SuccessMessage message={success} />
      {meetings.length === 0 ? <EmptyState title="No meetings found" message="Booked meetings will appear here." /> : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Mentor</th>
                <th>Agenda</th>
                <th>Status</th>
                <th>Immutable Audit Notes & Action Items</th>
                <th>Feedback / Actions</th>
              </tr>
            </thead>
            <tbody>
              {meetings.map((meeting) => {
                const existingFb = feedbackMap[meeting._id];
                return (
                  <tr key={meeting._id}>
                    <td>{formatDateTime(meeting.date)}</td>
                    <td>{userName(meeting.mentor)}</td>
                    <td>{meeting.agenda || "N/A"}</td>
                    <td><span className={`status ${meeting.status}`}>{meeting.status}</span></td>
                    <td>
                      <div>{meeting.notes || "No notes recorded yet"}</div>
                      {Array.isArray(meeting.actionItems) && meeting.actionItems.length > 0 && (
                        <ul style={{ margin: "6px 0 0", paddingLeft: "18px", fontSize: "0.88rem", color: "var(--muted)" }}>
                          {meeting.actionItems.map((item, idx) => <li key={idx}>{item}</li>)}
                        </ul>
                      )}
                    </td>
                    <td>
                      <div className="button-row">
                        {meeting.status === "scheduled" && (
                          <button
                            type="button"
                            className="button button-danger button-small"
                            onClick={() => handleCancel(meeting._id)}
                          >
                            Cancel
                          </button>
                        )}
                        {existingFb ? (
                          <span className="status completed" title={existingFb.comment}>
                            {"★".repeat(existingFb.rating)} ({existingFb.rating}/5)
                          </span>
                        ) : (
                          meeting.status !== "cancelled" && (
                            <button
                              type="button"
                              className="button button-secondary button-small"
                              onClick={() => {
                                setRatingModal(meeting);
                                setRatingForm({ rating: 5, comment: "" });
                              }}
                            >
                              Rate Session
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {ratingModal && (
        <Modal title="Submit Session Feedback" onClose={() => setRatingModal(null)}>
          <form className="form" onSubmit={handleFeedbackSubmit}>
            <p className="muted">
              Evaluating session with <strong>{userName(ratingModal.mentor)}</strong> on {formatDateTime(ratingModal.date)}
            </p>
            <label>
              Star Rating (1 to 5)
              <select
                value={ratingForm.rating}
                onChange={(e) => setRatingForm({ ...ratingForm, rating: Number(e.target.value) })}
              >
                <option value={5}>★★★★★ (5 - Excellent)</option>
                <option value={4}>★★★★☆ (4 - Very Good)</option>
                <option value={3}>★★★☆☆ (3 - Satisfactory)</option>
                <option value={2}>★★☆☆☆ (2 - Needs Improvement)</option>
                <option value={1}>★☆☆☆☆ (1 - Poor)</option>
              </select>
            </label>
            <label>
              Qualitative Review
              <textarea
                rows="3"
                placeholder="Share your feedback on the advising session..."
                value={ratingForm.comment}
                onChange={(e) => setRatingForm({ ...ratingForm, comment: e.target.value })}
              />
            </label>
            <button type="submit" className="button" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit Feedback"}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
