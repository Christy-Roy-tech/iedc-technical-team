import { firebaseConfig } from "./firebase.js";
import { sendIdeaStatusUpdateEmail } from "./email_notifier.js";
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/9.17.1/firebase-app.js";
import {
  getFirestore,
  collection,
  query,
  orderBy,
  getDocs,
  addDoc,
  deleteDoc,
  doc as firestoreDoc,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/9.17.1/firebase-firestore.js";
const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const db = getFirestore(app);

// Problem Shelf Management
const adminProblemList = document.getElementById("adminProblemList");
const addProblemBtn = document.getElementById("addProblemBtn");

async function loadAdminProblems() {
  if (!adminProblemList) return;
  try {
    const q = query(collection(db, "problems"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    if (snap.empty) {
      adminProblemList.innerHTML = `<div class="col-12 text-muted small">No problems added to the shelf yet.</div>`;
      return;
    }
    adminProblemList.innerHTML = snap.docs
      .map((d) => {
        const p = d.data();
        return `
          <div class="col-md-6">
            <div class="card p-3 h-100" style="border-radius: 8px;">
              <div class="d-flex justify-content-between align-items-start">
                <div>
                  <strong>${p.title || "Untitled"}</strong>
                  ${p.category ? `<span class="badge bg-secondary ms-1">${p.category}</span>` : ""}
                </div>
                <button type="button" class="btn btn-outline-danger btn-sm delete-problem-btn" data-id="${d.id}">Delete</button>
              </div>
              <p class="small mb-0 mt-2">${p.description || ""}</p>
            </div>
          </div>
        `;
      })
      .join("");

    document.querySelectorAll(".delete-problem-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-id");
        btn.disabled = true;
        try {
          await deleteDoc(firestoreDoc(db, "problems", id));
          await loadAdminProblems();
        } catch (err) {
          console.error("Failed to delete problem:", err);
          btn.disabled = false;
        }
      });
    });
  } catch (err) {
    console.error("Error loading problems:", err);
  }
}

if (addProblemBtn) {
  addProblemBtn.addEventListener("click", async () => {
    const title = document.getElementById("problemTitle").value.trim();
    const category = document.getElementById("problemCategory").value.trim();
    const description = document.getElementById("problemDesc").value.trim();
    const feedback = document.getElementById("problemFeedback");

    if (!title || !description) {
      feedback.textContent = "Please enter both title and description.";
      feedback.className = "ms-2 small text-danger";
      return;
    }

    addProblemBtn.disabled = true;
    feedback.textContent = "Adding...";
    try {
      await addDoc(collection(db, "problems"), {
        title,
        category,
        description,
        createdAt: new Date().toISOString(),
      });
      document.getElementById("problemTitle").value = "";
      document.getElementById("problemCategory").value = "";
      document.getElementById("problemDesc").value = "";
      feedback.textContent = "Added!";
      feedback.className = "ms-2 small text-success";
      await loadAdminProblems();
    } catch (err) {
      console.error("Error adding problem:", err);
      feedback.textContent = "Error: " + err.message;
      feedback.className = "ms-2 small text-danger";
    } finally {
      addProblemBtn.disabled = false;
    }
  });
}

loadAdminProblems();

const ideasQuery = query(collection(db, "ideas"), orderBy("timestamp", "desc"));
const querySnapshot = await getDocs(ideasQuery);
let collapse = 'collapse';
let count = 1;
querySnapshot.forEach((doc) => {
  const data = doc.data();
  const status = data.status || "Pending";
  const trackingCode = data.trackingCode || "N/A";
  const groupId = data.groupId || "N/A";
  const groupName = data.groupName || `${data.firstname || ""} ${data.lname || ""}`.trim();
  const adminMessage = data.adminMessage || "";
  let badgeClass = "bg-warning text-dark";
  if (status === "Approved" || status === "Stage 2 Approved") badgeClass = "bg-success";
  else if (status === "Stage 1 Approved" || status === "Stage 2 Validation") badgeClass = "bg-info text-dark";
  else if (status === "Disapproved") badgeClass = "bg-danger";

  const membersHtml = Array.isArray(data.members) && data.members.length
    ? data.members
        .map(
          (m, idx) => `
          <li>
            <strong>Member ${idx + 1}:</strong> ${m.name} (${m.branch} - Year ${m.year}, ${m.semester})<br>
            <small>Email: ${m.email} | Phone: ${m.phone}</small>
          </li>`
        )
        .join("")
    : `
      <li>Email: ${data.email || "N/A"}</li>
      <li>Phone: ${data.phno || "N/A"}</li>
      <li>Class: ${data.year || ""} ${data.branch || ""}</li>
    `;

  function displayEvent(eventData) {
    const eventContainer = document.getElementById("accordionFlushExample");
    const eventDiv = document.createElement("div");
    eventDiv.className = "accordion accordion-flush";
    const collapseId = collapse + count;
    eventDiv.innerHTML = `
      <div class="accordion-item" style="border:1px solid rgb(145 145 145 / 45%);border-radius: 8px;">
      <h2 class="accordion-header" style="border-radius: 5px;">
      <button class="accordion-button collapsed" type="button" data-bs-toggle="collapse"
      data-bs-target="#${collapseId}" aria-expanded="false" aria-controls="${collapseId}">
            ${data.ideatitle} &emsp; | &emsp;<span>${groupName}</span>
            ${data.problemTitle ? `<div class="mt-1"><span class="badge bg-info text-dark">From Problem Shelf: ${data.problemTitle}${data.problemCategory ? ` (${data.problemCategory})` : ""}</span></div>` : ""}
            &emsp;<span class="badge bg-info text-dark ms-2">${groupId}</span>
            &emsp;<span class="badge bg-secondary ms-2">${trackingCode}</span>
            &emsp;<span class="badge ${badgeClass} ms-2" id="badge-${doc.id}">${status}</span>
          </button>
      </h2>
      <div id="${collapseId}" class="accordion-collapse collapse" data-bs-parent="#accordionFlushExample">
          
          <div class="accordion-body">
          <span style="color:red">${data.timestamp}</span> 
              <ul class="idea-list">
                  <li>
                      Group Name: <strong>${groupName}</strong> | Group ID: <strong>${groupId}</strong>
                  </li>
                  <li>
                      Tracking Code: <strong>${trackingCode}</strong>
                  </li>
                  ${membersHtml}
                  <li>
                      Description: <br>
                      ${data.description}
                  </li>
                  <li>
                  Insights about the team and progress so far!: <br>
                  ${data.insights}
              </li>
                  
              </ul>
              <hr />
              <div class="mt-3">
                <label class="form-label fw-bold">Review Status</label>
                <select class="form-select mb-2" id="status-${doc.id}">
                  <option value="Pending" ${status === "Pending" ? "selected" : ""}>Pending</option>
                  <option value="Stage 1 Approved" ${status === "Stage 1 Approved" ? "selected" : ""}>Stage 1 Approved</option>
                  <option value="Stage 2 Validation" ${status === "Stage 2 Validation" ? "selected" : ""}>Stage 2 Validation</option>
                  <option value="Stage 2 Approved" ${status === "Stage 2 Approved" ? "selected" : ""}>Stage 2 Approved</option>
                  <option value="Approved" ${status === "Approved" ? "selected" : ""}>Approved</option>
                  <option value="Disapproved" ${status === "Disapproved" ? "selected" : ""}>Disapproved</option>
                </select>
                <label class="form-label fw-bold">Message to Submitter</label>
                <textarea class="form-control mb-2" id="msg-${doc.id}" rows="2" placeholder="Add feedback or next steps...">${adminMessage}</textarea>
                <button type="button" class="btn btn-primary btn-sm" id="save-${doc.id}">Save Review</button>
                <span class="ms-2 small" id="feedback-${doc.id}"></span>
              </div>
          </div>
      </div>
  </div>
  </div>    
    `;
    count = count+1;

    eventContainer.appendChild(eventDiv);

    const saveBtn = document.getElementById(`save-${doc.id}`);
    saveBtn.addEventListener("click", async () => {
      const newStatus = document.getElementById(`status-${doc.id}`).value;
      const newMsg = document.getElementById(`msg-${doc.id}`).value.trim();
      const feedbackEl = document.getElementById(`feedback-${doc.id}`);
      const badgeEl = document.getElementById(`badge-${doc.id}`);

      saveBtn.disabled = true;
      feedbackEl.textContent = "Saving...";
      try {
        await updateDoc(firestoreDoc(db, "ideas", doc.id), {
          status: newStatus,
          adminMessage: newMsg,
        });
        badgeEl.textContent = newStatus;
        badgeEl.className = "badge ms-2 " + (
          newStatus === "Approved" || newStatus === "Stage 2 Approved" ? "bg-success" :
          newStatus === "Stage 1 Approved" || newStatus === "Stage 2 Validation" ? "bg-info text-dark" :
          newStatus === "Disapproved" ? "bg-danger" :
          "bg-warning text-dark"
        );
        const recipientEmail =
          data.submittedByEmail ||
          data.email ||
          (Array.isArray(data.members) && data.members[0] && data.members[0].email) ||
          "";
        const emailResult = await sendIdeaStatusUpdateEmail({
          toEmail: recipientEmail,
          toName: data.firstname || (Array.isArray(data.members) && data.members[0] && data.members[0].name) || groupName,
          groupName,
          groupId,
          trackingCode,
          ideatitle: data.ideatitle,
          status: newStatus,
          adminMessage: newMsg,
        });
        feedbackEl.textContent = emailResult.sent
          ? "Saved & Email Sent!"
          : "Saved! (Configure EmailJS in config.js to send emails)";
        feedbackEl.className = "ms-2 small text-success";
      } catch (err) {
        console.error("Failed to update idea:", err);
        feedbackEl.textContent = "Error saving: " + err.message;
        feedbackEl.className = "ms-2 small text-danger";
      } finally {
        saveBtn.disabled = false;
      }
    });
  }
  const eventData = {
    name: "Arduino Workshop",
    date: "12th October 2023",
    time: "9:00 am",
    registrations: 38,
    location: "SCIE Lab",
    registerBefore: "10th October, 11:59pm",
    requirements: ["Laptop", "Basic HTML Knowledge"],
    registrationLink: "https://docs.google.com/forms/u/0/",
  };
  displayEvent(eventData);
});
