import { useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import ErrorMessage from "../../components/ErrorMessage";
import Loading from "../../components/Loading";
import SuccessMessage from "../../components/SuccessMessage";
import {
  batchAllocate,
  createAssignment,
  entityId,
  formatDateTime,
  getAssignments,
  getErrorMessage,
  getPayload,
  getUsers,
  reassignStudent,
  userName
} from "../../services/api";

export default function ReassignMentee() {
  const [assignments, setAssignments] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [students, setStudents] = useState([]);
  const [selected, setSelected] = useState({});
  const [manualForm, setManualForm] = useState({ studentId: "", facultyId: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = async () => {
    const [assignmentResponse, userResponse] = await Promise.all([getAssignments(), getUsers()]);
    const allAssignments = getPayload(assignmentResponse);
    const allUsers = getPayload(userResponse);
    const facultyUsers = allUsers.filter((item) => item.role === "faculty");
    const studentUsers = allUsers.filter((item) => item.role === "student");
    setAssignments(allAssignments);
    setFaculty(facultyUsers);
    setStudents(studentUsers);
    setSelected(
      Object.fromEntries(
        allAssignments.map((assignment) => [
          assignment._id,
          entityId(assignment.facultyId) || facultyUsers[0]?._id || ""
        ])
      )
    );
    setManualForm((prev) => ({
      studentId: prev.studentId || studentUsers[0]?._id || "",
      facultyId: prev.facultyId || facultyUsers[0]?._id || ""
    }));
  };

  useEffect(() => {
    load().catch((err) => setError(getErrorMessage(err))).finally(() => setLoading(false));
  }, []);

  const reassign = async (assignmentId) => {
    setError("");
    setSuccess("");
    try {
      await reassignStudent(assignmentId, selected[assignmentId]);
      setSuccess("Student reassigned successfully.");
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleManualAllocate = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      await createAssignment({
        studentId: manualForm.studentId,
        facultyId: manualForm.facultyId,
        status: "active"
      });
      setSuccess("Student manually allocated to faculty mentor.");
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleBatch = async () => {
    setError("");
    setSuccess("");
    try {
      const res = await batchAllocate();
      setSuccess(res.data?.message || "Batch allocation completed.");
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  if (loading) return <Loading />;
  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">Admin</p>
          <h2>Allocate & Reassign Mentees</h2>
        </div>
        <button type="button" className="button button-secondary" onClick={handleBatch}>
          Trigger Batch Intra-Dept Allocation
        </button>
      </div>
      <ErrorMessage message={error} />
      <SuccessMessage message={success} />

      <form className="form panel-form grid-form" onSubmit={handleManualAllocate} style={{ marginBottom: "22px" }}>
        <h3 className="full-field">Manual Student–Faculty Allocation</h3>
        <label>
          Student
          <select value={manualForm.studentId} onChange={(e) => setManualForm({ ...manualForm, studentId: e.target.value })}>
            {students.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name} ({s.department})
              </option>
            ))}
          </select>
        </label>
        <label>
          Faculty Mentor
          <select value={manualForm.facultyId} onChange={(e) => setManualForm({ ...manualForm, facultyId: e.target.value })}>
            {faculty.map((f) => (
              <option key={f._id} value={f._id}>
                {f.name} ({f.department})
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="button">Allocate Mentor</button>
      </form>

      {assignments.length === 0 ? <EmptyState title="No assignments found" message="Mentor assignments will appear here." /> : (
        <div className="table-wrap"><table><thead><tr><th>Student</th><th>Current Faculty</th><th>Status</th><th>Date Assigned</th><th>New Faculty</th><th>Action</th></tr></thead><tbody>
          {assignments.map((assignment) => (
            <tr key={assignment._id}>
              <td>{userName(assignment.studentId)}</td>
              <td>{userName(assignment.facultyId, "Unassigned")}</td>
              <td><span className={`status ${assignment.status}`}>{assignment.status}</span></td>
              <td>{formatDateTime(assignment.dateAssigned || assignment.createdAt)}</td>
              <td><select value={selected[assignment._id] || ""} onChange={(e) => setSelected({ ...selected, [assignment._id]: e.target.value })}>{faculty.map((member) => <option key={member._id} value={member._id}>{member.name} ({member.department})</option>)}</select></td>
              <td><button type="button" className="button button-small" onClick={() => reassign(assignment._id)} disabled={!selected[assignment._id]}>Reassign</button></td>
            </tr>
          ))}
        </tbody></table></div>
      )}
    </section>
  );
}
