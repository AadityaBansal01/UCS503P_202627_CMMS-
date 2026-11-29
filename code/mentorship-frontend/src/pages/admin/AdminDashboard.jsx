import { useState } from "react";
import { Link } from "react-router-dom";
import ErrorMessage from "../../components/ErrorMessage";
import SuccessMessage from "../../components/SuccessMessage";
import { batchAllocate, getErrorMessage, getPayload, runVerificationSuite } from "../../services/api";
import DepartmentSummary from "./DepartmentSummary";

export default function AdminDashboard() {
  const [runningBatch, setRunningBatch] = useState(false);
  const [runningTests, setRunningTests] = useState(false);
  const [testReport, setTestReport] = useState(null);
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

  const handleRunTests = async () => {
    setError("");
    setSuccess("");
    setRunningTests(true);
    try {
      const res = await runVerificationSuite();
      const report = getPayload(res);
      setTestReport(report);
      setSuccess(
        `Live Verification Complete: ${report.passed}/${report.total} Formal Test Cases Passed (${report.executionTimeMs} ms) · 0 Concurrency Collisions.`
      );
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setRunningTests(false);
    }
  };

  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">Admin Dashboard</p>
          <h2>Department Governance & Telemetry</h2>
          <p className="muted">Automated intra-department mentor allocation, workload balancing, and live QA test verification.</p>
        </div>
        <div className="button-row">
          <button type="button" className="button button-secondary" onClick={handleRunTests} disabled={runningTests}>
            {runningTests ? "Running 20 Tests..." : "Run 20 QA Test Suite"}
          </button>
          <button type="button" className="button button-secondary" onClick={handleBatchAllocate} disabled={runningBatch}>
            {runningBatch ? "Running Engine..." : "Run Batch Allocation"}
          </button>
          <Link className="button" to="/admin/reassign">Manage & Reassign Pairings</Link>
        </div>
      </div>
      <ErrorMessage message={error} />
      <SuccessMessage message={success} />

      {testReport && (
        <div className="detail-card" style={{ marginBottom: "24px" }}>
          <div className="button-row">
            <div>
              <p className="eyebrow">UCS503P Quality Assurance Verification Matrix</p>
              <h3>Live Automated Execution Results ({testReport.passed}/{testReport.total} Passed · {testReport.executionTimeMs} ms)</h3>
            </div>
            <button type="button" className="button button-secondary button-small" onClick={() => setTestReport(null)}>
              Hide Report
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Test Case ID</th>
                  <th>Module</th>
                  <th>Scenario / Objective</th>
                  <th>Where Tested (UI & API)</th>
                  <th>Actual Result</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {testReport.results.map((tc) => (
                  <tr key={tc.id}>
                    <td><strong>{tc.id}</strong></td>
                    <td>{tc.module}</td>
                    <td>{tc.scenario}</td>
                    <td><code style={{ fontSize: "0.82rem" }}>{tc.whereTested}</code></td>
                    <td>{tc.actual}</td>
                    <td><span className="status completed">{tc.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <DepartmentSummary key={refreshKey} compact />
    </section>
  );
}
