import { useState } from "react";
import { Link } from "react-router-dom";
import ErrorMessage from "../../components/ErrorMessage";
import SuccessMessage from "../../components/SuccessMessage";
import { batchAllocate, getErrorMessage, getPayload } from "../../services/api";
import DepartmentSummary from "./DepartmentSummary";

export default function AdminDashboard() {
  const [runningBatch, setRunningBatch] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const handleBatchAllocate = async () => {
    setError("");
    setSuccess("");
    setRunningBatch(true);
    try {
      const res = await batchAllocate();
      const data = getPayload(res);
      setSuccess(
        res.data?.message ||
          `Batch allocation completed (${data?.allocatedCount ?? 0} students matched within department).`
      );
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setRunningBatch(false);
    }
  };

  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">Admin Dashboard</p>
          <h2>Department Governance & Telemetry</h2>
          <p className="muted">Automated intra-department mentor allocation, workload balancing, and session analytics.</p>
        </div>
        <div className="button-row">
          <button type="button" className="button button-secondary" onClick={handleBatchAllocate} disabled={runningBatch}>
            {runningBatch ? "Running Engine..." : "Run Batch Allocation Engine"}
          </button>
          <Link className="button" to="/admin/reassign">Manage & Reassign Pairings</Link>
        </div>
      </div>
      <ErrorMessage message={error} />
      <SuccessMessage message={success} />
      <DepartmentSummary key={refreshKey} compact />
    </section>
  );
}
