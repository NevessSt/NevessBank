let nodemailer = null;
try {
  nodemailer = require('nodemailer');
} catch (e) {
  // nodemailer not installed; use console fallback
}
let logger = console;
try {
  ({ logger } = require('./logger'));
} catch (e) {
  // logger not available; use console
}

const makeTransport = () => {
  if (!nodemailer) return null;
  const service = process.env.SMTP_SERVICE; // e.g., 'gmail'
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const secure = process.env.SMTP_SECURE === 'true';

  // Prefer service-based transport when specified
  if (service === 'gmail' && user && pass) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass }
    });
  }

  if (!host || !user || !pass) {
    return null; // fallback to console
  }

  return nodemailer.createTransport({ host, port, secure, auth: { user, pass } });
};

async function sendEmail({ to, subject, html, text }) {
  const from = process.env.SMTP_FROM || 'no-reply@nevessbank.com';
  const transport = makeTransport();

  if (!transport) {
    logger.warn('SMTP not configured or nodemailer missing; printing email to console');
    console.log('--- EMAIL Fallback ---');
    console.log('To:', to);
    console.log('Subject:', subject);
    console.log('Text:', text);
    console.log('HTML:', html);
    console.log('----------------------');
    return { fallback: true };
  }

  const info = await transport.sendMail({ from, to, subject, text, html });
  logger.info(`Email sent: ${info.messageId}`);
  return info;
}

module.exports = { sendEmail };