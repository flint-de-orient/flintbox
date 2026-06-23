// Demo Request emails — POST /demo-request  (reached via the frontend as /api-backend/demo-request)
//   1. Admin notification  -> ADMIN_EMAIL (common.fdo@gmail.com)
//   2. Customer confirmation -> the prospect's work email
// Uses Gmail SMTP with an App Password (EMAIL_USER / EMAIL_PASS in backend/.env).

const express = require("express");
const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");

const router = express.Router();

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "common.fdo@gmail.com";

// Admin-notification transport (EMAIL_USER / EMAIL_PASS).
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// Customer-confirmation transport — uses a SEPARATE account / App Password.
// Falls back to the admin account if the confirmation vars aren't set.
const CONFIRM_USER = process.env.CONFIRM_EMAIL_USER || process.env.EMAIL_USER;
const confirmTransporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: CONFIRM_USER,
    pass: process.env.CONFIRM_EMAIL_PASS || process.env.EMAIL_PASS,
  },
});

// Load templates once at startup.
const TEMPLATES_DIR = path.join(__dirname, "..", "templates");
const adminTemplate = fs.readFileSync(path.join(TEMPLATES_DIR, "admin-notification.html"), "utf8");
const customerTemplate = fs.readFileSync(path.join(TEMPLATES_DIR, "customer-confirmation.html"), "utf8");

// Inline logo (referenced in templates as src="cid:flintboxlogo") so it always renders in email clients.
const logoAttachment = {
  filename: "flintbox-logo.jpg",
  path: path.join(__dirname, "..", "assets", "flintbox-logo.jpg"),
  cid: "flintboxlogo",
};

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function fillTemplate(template, data) {
  return template.replace(/{{\s*(\w+)\s*}}/g, (_, key) => escapeHtml(data[key] ?? ""));
}

const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || ""));

router.post("/", async (req, res) => {
  try {
    const { firstName, lastName, workEmail, company, mobile, helpMessage } = req.body || {};

    if (!firstName || !workEmail || !isEmail(workEmail)) {
      return res.status(400).json({ success: false, message: "First name and a valid work email are required." });
    }

    const data = {
      First_name: firstName,
      Last_name: lastName || "",
      Work_email: workEmail,
      Company: company || "—",
      Mobile_number: mobile || "—",
      How_can_we_help: helpMessage || "—",
    };

    const adminHtml = fillTemplate(adminTemplate, data);
    const customerHtml = fillTemplate(customerTemplate, data);

    // Plain-text alternatives. HTML-only emails are a common spam signal, so we
    // always include a text/plain part alongside the HTML.
    const adminText =
      `New Demo Request\n\n` +
      `Name: ${firstName} ${lastName || ""}\n` +
      `Work Email: ${workEmail}\n` +
      `Company: ${company || "-"}\n` +
      `Mobile Number: ${mobile || "-"}\n` +
      `How can we help: ${helpMessage || "-"}\n`;

    const customerText =
      `Hi ${firstName},\n\n` +
      `Thanks for requesting a demo of Flintbox AI. We've received your request.\n\n` +
      `What happens next?\n` +
      `1. Review: Our technology experts are currently reviewing your requirements.\n` +
      `2. Scheduling: Within 24 business hours we'll email you a personalized booking link.\n` +
      `3. Live Demo: We'll walk you through a tailored demo and answer your questions.\n\n` +
      `Visit our website: https://flintbox.io\n\n` +
      `Best regards,\nThe Flintbox AI Team\n` +
      `support@flintbox.io`;

    // 1) Admin notification — this is the critical one; if it fails the request fails.
    await transporter.sendMail({
      from: `"Flintbox AI" <${process.env.EMAIL_USER}>`,
      to: ADMIN_EMAIL,
      replyTo: workEmail,
      subject: "New Demo Request — Flintbox AI",
      text: adminText,
      html: adminHtml,
      attachments: [logoAttachment],
    });

    // 2) Customer confirmation — sent from the SEPARATE confirmation account.
    // Non-blocking: if it fails (e.g. bad CONFIRM_EMAIL_PASS) we still report success,
    // because the admin notification already went through. The failure is logged.
    let confirmationSent = true;
    try {
      await confirmTransporter.sendMail({
        from: `"Flintbox AI" <${CONFIRM_USER}>`,
        to: workEmail,
        replyTo: `"Flintbox AI" <${CONFIRM_USER}>`,
        subject: "Thanks for requesting a Flintbox AI demo",
        text: customerText,
        html: customerHtml,
        attachments: [logoAttachment],
        headers: {
          // Helps Gmail/Outlook classify this as a legitimate transactional email.
          "List-Unsubscribe": `<mailto:${CONFIRM_USER}?subject=unsubscribe>`,
          "X-Entity-Ref-ID": `demo-${Date.now()}`,
        },
      });
    } catch (confirmErr) {
      confirmationSent = false;
      console.error("[POST /demo-request] confirmation email FAILED:", confirmErr.message);
    }

    console.log("[POST /demo-request] Sent for:", workEmail, "| confirmation:", confirmationSent);
    return res.status(200).json({ success: true, message: "Demo request submitted.", confirmationSent });
  } catch (err) {
    console.error("[POST /demo-request] ERROR:", err.message);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
});

module.exports = router;
