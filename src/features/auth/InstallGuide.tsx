import { useState } from 'react'

/** Safari, not installed yet: the installed app cannot see Safari's storage, so the code is shown big to remember. */
export default function InstallGuide({ code, onContinue }: { code: string; onContinue: () => void }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true) } catch { setCopied(false) }
  }
  return (
    <main className="auth">
      <h1 className="neon-title">استراحة</h1>
      <h2 className="auth-h">ثبّتها على جوالك</h2>
      {code && (
        <div className="code-box">
          <span className="muted">كود الاستراحة</span>
          <bdi dir="ltr" className="code-big">{code}</bdi>
          <button type="button" className="btn btn-ghost" onClick={copy}>{copied ? 'انتسخ ✓' : 'انسخ الكود'}</button>
        </div>
      )}
      <ol className="steps">
        <li>اضغط زر المشاركة تحت في سفاري.</li>
        <li>اختر «إضافة إلى الشاشة الرئيسية».</li>
        <li>افتح استراحة من الشاشة الرئيسية ودخّل الكود.</li>
      </ol>
      <p className="muted small">التطبيق المثبت ما يشوف اللي في سفاري، عشان كذا احفظ الكود.</p>
      <button type="button" className="btn btn-ghost" onClick={onContinue}>كمّل من المتصفح</button>
    </main>
  )
}
