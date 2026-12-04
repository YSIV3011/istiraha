import { Link } from 'react-router-dom'
import './settings.css'

const ITEMS = [
  { to: '/orders', icon: '🍔', title: 'طلب أكل جماعي', sub: 'كل واحد يضيف طلبه، والفاتورة تنقسم صنف صنف' },
  { to: '/more/report', icon: '🔥', title: 'تقرير الفضايح', sub: 'كل شهر: مين الكريم، مين المديون، ومين الغايب' },
  { to: '/more/watch', icon: '📺', title: 'وش نشوف', sub: 'أفلام ومسلسلات ويوتيوب للجلسة، صوّت وقيّم' },
  { to: '/votes', icon: '🗳️', title: 'التصويت', sub: 'أي شي للاستراحة بـ500 أو أكثر يبيله 3 من 5' },
  { to: '/more/jokes', icon: '😂', title: 'نكتنا', sub: 'نكتكم الخاصة تطلع داخل التطبيق، وتبقى بينكم' },
  { to: '/more/settings', icon: '⚙️', title: 'الإعدادات', sub: 'إيموجيك، رقم STC Bank، وتطلع من الحساب' },
  { to: '/more/activity', icon: '📜', title: 'سجل النشاط', sub: 'مين سوّى وش. محد يقدر ينكر' },
  { to: '/more/trash', icon: '🗑️', title: 'المحذوفات', sub: 'ترجّع أي مصروف انحذف خلال 30 يوم' },
]

export default function MoreMenu() {
  return (
    <main className="screen">
      <h1>المزيد</h1>
      <nav className="more-list" aria-label="المزيد">
        {ITEMS.map(it => (
          <Link key={it.to} to={it.to} className="more-item">
            <span className="more-icon" aria-hidden="true">{it.icon}</span>
            <span className="more-text">
              <span>{it.title}</span>
              <span className="muted small">{it.sub}</span>
            </span>
          </Link>
        ))}
      </nav>
    </main>
  )
}
