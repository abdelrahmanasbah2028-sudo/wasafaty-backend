// mailer.js - إرسال الإيميلات
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_PASS
  }
});

// إرسال إيميل تأكيد التسجيل
async function sendVerificationEmail(toEmail, name, token) {
  const url = `${process.env.FRONTEND_URL}?verify=${token}`;
  await transporter.sendMail({
    from: `"وصفاتي 🍽" <${process.env.GMAIL_USER}>`,
    to: toEmail,
    subject: 'تأكيد حسابك في وصفاتي',
    html: `
      <div dir="rtl" style="font-family:Arial,sans-serif;max-width:500px;margin:0 auto;padding:20px;background:#f5f3ef;border-radius:16px">
        <div style="text-align:center;margin-bottom:20px">
          <h1 style="color:#e8572a;font-size:28px">🍽 وصفاتي</h1>
        </div>
        <div style="background:#fff;border-radius:12px;padding:24px">
          <h2 style="color:#1a1a1a;margin-bottom:12px">أهلاً ${name}! 👋</h2>
          <p style="color:#555;line-height:1.8;margin-bottom:20px">
            شكراً لتسجيلك في وصفاتي. اضغط على الزرار اللي تحت عشان تأكد إيميلك وتبدأ تشارك وصفاتك!
          </p>
          <div style="text-align:center;margin:24px 0">
            <a href="${url}" style="background:#e8572a;color:#fff;padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:16px;display:inline-block">
              ✅ تأكيد الإيميل
            </a>
          </div>
          <p style="color:#aaa;font-size:12px;text-align:center;margin-top:16px">
            الرابط ده صالح لمدة 24 ساعة فقط
          </p>
        </div>
      </div>
    `
  });
}

// إرسال إيميل إعادة تعيين الباسوورد
async function sendResetEmail(toEmail, name, token) {
  const url = `${process.env.FRONTEND_URL}?reset=${token}`;
  await transporter.sendMail({
    from: `"وصفاتي 🍽" <${process.env.GMAIL_USER}>`,
    to: toEmail,
    subject: 'إعادة تعيين كلمة السر - وصفاتي',
    html: `
      <div dir="rtl" style="font-family:Arial,sans-serif;max-width:500px;margin:0 auto;padding:20px;background:#f5f3ef;border-radius:16px">
        <div style="text-align:center;margin-bottom:20px">
          <h1 style="color:#e8572a;font-size:28px">🍽 وصفاتي</h1>
        </div>
        <div style="background:#fff;border-radius:12px;padding:24px">
          <h2 style="color:#1a1a1a;margin-bottom:12px">إعادة تعيين كلمة السر 🔑</h2>
          <p style="color:#555;line-height:1.8;margin-bottom:20px">
            إنت طلبت إعادة تعيين كلمة السر بتاعتك. اضغط على الزرار اللي تحت عشان تعمل كلمة سر جديدة.
          </p>
          <div style="text-align:center;margin:24px 0">
            <a href="${url}" style="background:#e8572a;color:#fff;padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:16px;display:inline-block">
              🔑 تعيين كلمة سر جديدة
            </a>
          </div>
          <p style="color:#aaa;font-size:12px;text-align:center;margin-top:16px">
            لو مطلبتش ده، تجاهل الإيميل ده. الرابط صالح ساعة واحدة بس.
          </p>
        </div>
      </div>
    `
  });
}

module.exports = { sendVerificationEmail, sendResetEmail };
