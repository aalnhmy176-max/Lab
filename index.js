/* اختياري: بريد تأكيد بعد حذف الحساب (يتطلب خطة Blaze + إضافة Firebase "Trigger Email from Firestore") */
const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');
admin.initializeApp();

exports.onAccountDeleted = functions.auth.user().onDelete(async (user) => {
  if (!user.email) return;
  await admin.firestore().collection('mail').add({
    to: user.email,
    message: {
      subject: 'تم حذف حسابك نهائياً — نظام معمل الأسنان',
      html: '<div dir="rtl" style="font-family:Tahoma,sans-serif"><h3>تم حذف حسابك وبياناتك نهائياً</h3>' +
            '<p>إن لم تكن أنت من طلب ذلك، تواصل معنا فوراً.</p></div>'
    }
  });
  await admin.firestore().collection('deletion_log').add({
    email: user.email, at: admin.firestore.FieldValue.serverTimestamp(), by: 'auth-trigger'
  });
});
