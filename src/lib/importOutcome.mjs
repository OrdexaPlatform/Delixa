/**
 * Decide what an import batch actually did, so a batch can never be reported
 * as successful when no shipment was created.
 */
export function importOutcome({ created = 0, failed = 0, errors = [] } = {}) {
  const createdCount = Math.max(0, Number(created) || 0);
  const failedCount = Math.max(0, Number(failed) || 0);
  if (createdCount === 0) {
    return {
      ok: false,
      createdCount,
      failedCount,
      reason: failedCount > 0
        ? `فشل إنشاء ${failedCount} شحنة: ${errors[0] || 'خطأ غير معروف'}`
        : 'لم يتم إنشاء أي شحنة من هذه الدفعة',
    };
  }
  return {
    ok: true,
    createdCount,
    failedCount,
    reason: failedCount > 0 ? `تم إنشاء ${createdCount} شحنة وفشل ${failedCount}` : '',
  };
}
