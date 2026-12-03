import Sheet from '../../components/Sheet'
import { ETA_OPTIONS, etaLabel, type Attendance, type AttendanceStatus } from '../../lib/attendance'

type Props = {
  open: boolean
  onClose: () => void
  current: Attendance | undefined
  onPick: (status: AttendanceStatus, eta: string | null) => void
}

export default function StatusSheet({ open, onClose, current, onPick }: Props) {
  const is = (s: AttendanceStatus) => current?.status === s
  return (
    <Sheet open={open} onClose={onClose} title="وش وضعك الليلة؟">
      <div className="status-options">
        <button type="button" className="status-btn status-here" aria-pressed={is('here')} onClick={() => onPick('here', null)}>
          موجود الحين
        </button>
        <div className="status-coming">
          <button type="button" className="status-btn status-coming-btn" aria-pressed={is('coming') && !current?.eta} onClick={() => onPick('coming', null)}>
            جاي
          </button>
          <div className="eta-chips" role="group" aria-label="متى بتوصل؟">
            {ETA_OPTIONS.map(e => (
              <button key={e} type="button" className="eta-chip" aria-pressed={is('coming') && current?.eta === e} onClick={() => onPick('coming', e)}>
                {etaLabel(e)}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="status-btn status-not" aria-pressed={is('not')} onClick={() => onPick('not', null)}>
          مو جاي الليلة
        </button>
      </div>
    </Sheet>
  )
}
