// إشعار فوري إلى جوالك عند وصول طلب حذف (يتطلب خطة Blaze). الإشعار عبر تطبيق ntfy المجاني.
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const { defineString } = require('firebase-functions/params');
const NTFY_TOPIC = defineString('NTFY_TOPIC'); // اسم قناة سرّي طويل، ضعه عند أول نشر

exports.onDeletionRequest = onDocumentWritten('deletion_requests/{code}', async (event) => {
  const after = event.data.after.exists ? event.data.after.data() : null;
  const before = event.data.before.exists ? event.data.before.data() : null;
  if (!after || after.status !== 'pending' || (before && before.status === 'pending')) return;
  await fetch('https://ntfy.sh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topic: NTFY_TOPIC.value(), title: 'طلب حذف حساب', priority: 5, tags: ['warning'],
      message: (after.labName || event.params.code) + ' — ' + (after.email || ''),
      click: 'https://dental-lab-2dc84.web.app/admin.html'
    })
  });
});
