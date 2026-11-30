---
title: Consolidated System Design Diagrams (All 8 UML Diagrams)
description: Complete collection of all 8 UML and architectural diagrams for the College Mentorship Management System (CMMS).
---

# 📐 CMMS Consolidated System Design (All 8 UML Diagrams)

This section consolidates all **8 formal UML and architectural models** engineered for the **College Mentorship Management System (CMMS)**:

1. **Use-Case Diagram**
2. **Data Flow Diagrams (DFD Level 0, Level 1, and Level 2)**
3. **Activity Diagram (Session Lifecycle)**
4. **Structural Class Diagram**
5. **Behavioral Sequence Diagram**
6. **Object Collaboration Diagram**
7. **Physical Deployment Diagram**
8. **Entity-Relationship (ER) Diagram**

---

## 1. UML Use-Case Diagram

Maps out the primary actors (**Student**, **Faculty Mentor**, and **Department Admin**) and their functional scopes within the CMMS boundary.

<div class="diagram-frame">
  <img src="../cmms_usecase_diagram.png" alt="CMMS Use Case Diagram" style="width: 100%; border-radius: 8px;" />
</div>

---

## 2. Data Flow Diagrams (DFD Levels 0, 1, and 2)

### Level 0 DFD (Context Diagram)
Models CMMS as a single central system interacting with Student, Faculty, and Department Admin.

<div class="diagram-frame">
  <img src="../DFD_level_0.jpeg" alt="Level 0 DFD" style="width: 100%; max-height: 500px; object-fit: contain; border-radius: 8px;" />
</div>

### Level 1 DFD (Functional Decomposition)
Decomposes the system into 4 major functional modules (**1.0 Allocation**, **2.0 Scheduling**, **3.0 Meeting Notes**, **4.0 Reporting & Dashboard**) and 4 persistent data stores (`D1 Users`, `D2 Assignments`, `D3 Meetings`, `D4 Notes`).

<div class="diagram-frame">
  <img src="../DFD_level_01.jpeg" alt="Level 1 DFD" style="width: 100%; max-height: 550px; object-fit: contain; border-radius: 8px;" />
</div>

### Level 2 DFD (Sub-Process Decomposition)
Details the internal validation, department matching, and conflict verification data flows.

<div class="diagram-frame">
  <img src="../DFD_level_2_1.0_Allocation.svg" alt="Level 2 DFD" style="width: 100%; max-height: 500px; border-radius: 8px;" />
</div>

---

## 3. UML Activity Diagram (Session Lifecycle)

Models the end-to-end operational flow from faculty office-hour slot publication and student booking to concurrency verification, meeting completion, immutable note logging, and feedback submission.

<div class="diagram-frame">
  <img src="../cmms_activity_diagram.svg" alt="CMMS Activity Diagram" style="width: 100%; max-height: 550px; border-radius: 8px;" />
</div>

---

## 4. UML Structural Class Diagram

Models `User`, `Student`, `Faculty`, `DepartmentAdmin`, `Assignment`, `AvailabilitySlot`, `Meeting`, and `MeetingNote` classes along with their attributes, methods, inheritance hierarchy, and multiplicities.

<div class="diagram-frame">
  <img src="../class-diagram%20%281%29.png" alt="CMMS Unified Class Diagram" style="width: 100%; border-radius: 8px;" />
</div>

---

## 5. UML Behavioral Sequence Diagram

Illustrates the time-ordered sequence of message exchanges across **Student**, **Faculty**, **React UI**, **Express API**, and **MongoDB**, including JWT role verification, atomic slot conflict checking (`201 Created` vs `409 Conflict`), and post-meeting note creation.

<div class="diagram-frame">
  <img src="../sequence-diagram.png" alt="CMMS Sequence Diagram" style="width: 100%; border-radius: 8px;" />
</div>

---

## 6. UML Object Collaboration Diagram

Represents the structural organization and numbered message exchanges between the React UI, JWT Authentication Middleware, Express API Controllers, and Mongoose Models.

<div class="diagram-frame">
  <img src="../Collaboration%20Diagram.png" alt="CMMS Collaboration Diagram" style="width: 100%; border-radius: 8px;" />
</div>

---

## 7. UML Physical Deployment Diagram

Illustrates the production deployment topology connecting the Client Browser, Vercel Frontend Edge Hosting, Node.js/Express REST API Runtime, and MongoDB Persistence Cluster over HTTPS/TLS.

<div class="diagram-frame">
  <img src="../deployment%20diagram.png" alt="CMMS Deployment Diagram" style="width: 100%; border-radius: 8px;" />
</div>

---

## 8. Entity-Relationship (ER) Diagram

Specifies the database entities, attributes, primary keys, foreign keys, and cardinalities across `USER`, `ASSIGNMENT`, `MEETING`, and `NOTE`.

<div class="diagram-frame">
  <img src="../Mentorship_Management_ER_Diagram.drawio.png" alt="CMMS ER Diagram" style="width: 100%; border-radius: 8px;" />
</div>
