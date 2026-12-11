import {
  EMAILJS_SERVICE_ID,
  EMAILJS_TEMPLATE_ID,
  EMAILJS_PUBLIC_KEY,
  ADMIN_NOTIFICATION_EMAIL,
} from "./config.js";

const EMAILJS_ENDPOINT = "https://api.emailjs.com/api/v1.0/email/send";

function isEmailConfigured() {
  return Boolean(
    EMAILJS_SERVICE_ID &&
      EMAILJS_TEMPLATE_ID &&
      EMAILJS_PUBLIC_KEY &&
      !EMAILJS_SERVICE_ID.startsWith("YOUR_") &&
      !EMAILJS_TEMPLATE_ID.startsWith("YOUR_") &&
      !EMAILJS_PUBLIC_KEY.startsWith("YOUR_")
  );
}

/**
 * Send a single email via EmailJS REST API.
 * Gracefully no-ops if EmailJS credentials are not configured in config.js.
 */
async function sendEmail(templateParams) {
  if (!isEmailConfigured()) {
    console.warn(
      "[EmailNotifier] EmailJS is not configured in assets/js/config.js. Skipping email:",
      templateParams.subject
    );
    return { sent: false, reason: "not_configured" };
  }

  try {
    const res = await fetch(EMAILJS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: EMAILJS_SERVICE_ID,
        template_id: EMAILJS_TEMPLATE_ID,
        user_id: EMAILJS_PUBLIC_KEY,
        template_params: templateParams,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      console.error("[EmailNotifier] Failed to send email:", errText);
      return { sent: false, reason: errText };
    }

    return { sent: true };
  } catch (err) {
    console.error("[EmailNotifier] Network error sending email:", err);
    return { sent: false, reason: err.message };
  }
}

/**
 * Send confirmation email to the submitter and notification email to the IEDC admin.
 */
export async function sendIdeaSubmissionEmails({
  groupName,
  groupId,
  trackingCode,
  ideatitle,
  description,
  problemTitle,
  submitterEmail,
  submitterName,
  members = [],
}) {
  const shelfLine = problemTitle ? `\nProblem Shelf Tag: ${problemTitle}` : "";
  const status = "Pending (Stage 1: Initial Review)";

  const userTask = submitterEmail
    ? sendEmail({
        to_email: submitterEmail,
        to_name: submitterName || groupName || "Innovator",
        subject: `[IEDC Idea Portal] Submission Confirmed: ${ideatitle} (${trackingCode})`,
        idea_title: ideatitle,
        group_name: groupName,
        group_id: groupId,
        tracking_code: trackingCode,
        status,
        message:
          `Hi ${submitterName || groupName},\n\n` +
          `Your idea "${ideatitle}" has been successfully submitted to the IEDC Saintgits Big Idea Portal.\n\n` +
          `Group Name: ${groupName}\n` +
          `Group ID: ${groupId}\n` +
          `Tracking Code: ${trackingCode}\n` +
          `Current Status: ${status}${shelfLine}\n\n` +
          `You will receive email updates as your submission progresses through Stage 1 and Stage 2 reviews.\n\n` +
          `Regards,\nIEDC Saintgits`,
      })
    : Promise.resolve({ sent: false, reason: "no_submitter_email" });

  const memberSummary = members
    .map((m, i) => `Member ${i + 1}: ${m.name} (${m.branch}, Yr ${m.year}, ${m.email}, ${m.phone})`)
    .join("\n");

  const adminTask = ADMIN_NOTIFICATION_EMAIL
    ? sendEmail({
        to_email: ADMIN_NOTIFICATION_EMAIL,
        to_name: "IEDC Admin",
        subject: `[New Idea Received] ${ideatitle} - ${groupName} (${trackingCode})`,
        idea_title: ideatitle,
        group_name: groupName,
        group_id: groupId,
        tracking_code: trackingCode,
        status,
        message:
          `A new idea has been submitted on the IEDC Big Idea Portal.\n\n` +
          `Idea Title: ${ideatitle}\n` +
          `Group Name: ${groupName}\n` +
          `Group ID: ${groupId}\n` +
          `Tracking Code: ${trackingCode}${shelfLine}\n\n` +
          `Team Members:\n${memberSummary || submitterEmail}\n\n` +
          `Description:\n${description}\n\n` +
          `Review it in the Admin Portal -> View Ideas.`,
      })
    : Promise.resolve({ sent: false, reason: "no_admin_email" });

  return Promise.all([userTask, adminTask]);
}

/**
 * Send a stage/status update email to the submitter when admin updates an idea's review.
 */
export async function sendIdeaStatusUpdateEmail({
  toEmail,
  toName,
  groupName,
  groupId,
  trackingCode,
  ideatitle,
  status,
  adminMessage,
}) {
  if (!toEmail) {
    return { sent: false, reason: "no_recipient_email" };
  }

  const feedbackLine = adminMessage
    ? `\nAdmin Feedback / Next Steps:\n${adminMessage}\n`
    : "";

  return sendEmail({
    to_email: toEmail,
    to_name: toName || groupName || "Innovator",
    subject: `[IEDC Idea Portal] Status Update (${status}): ${ideatitle}`,
    idea_title: ideatitle,
    group_name: groupName || "",
    group_id: groupId || "",
    tracking_code: trackingCode || "",
    status,
    message:
      `Hi ${toName || groupName || "Innovator"},\n\n` +
      `The status of your idea "${ideatitle}" (Tracking Code: ${trackingCode || "N/A"}) has been updated.\n\n` +
      `New Status / Stage: ${status}\n` +
      `${feedbackLine}\n` +
      `You can also check live status anytime on the IEDC Idea Portal using your tracking code.\n\n` +
      `Regards,\nIEDC Saintgits`,
  });
}
