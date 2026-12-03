export default function Splash({ failed, onRetry }: { failed?: boolean; onRetry?: () => void }) {
  return (
    <main className="auth">
      <h1 className="neon-title">استراحة</h1>
      {failed ? (
        <>
          <p className="muted">ما قدرنا نوصل للسيرفر. تأكد من النت وجرّب مرة ثانية.</p>
          <button type="button" className="btn btn-primary" onClick={onRetry}>جرّب مرة ثانية</button>
        </>
      ) : (
        <p className="muted" aria-live="polite">لحظة…</p>
      )}
    </main>
  )
}
