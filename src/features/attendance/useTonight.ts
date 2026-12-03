import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRepo } from '../../data/RepoContext'
import { qk } from '../../data/queries'
import type { AttendanceStatus } from '../../lib/attendance'
import { riyadhDay } from '../../lib/time'

/** Tonight's attendance (the day rolls over at 06:00 Riyadh) and a setter for my own status. */
export function useTonight() {
  const repo = useRepo()
  const qc = useQueryClient()
  const day = riyadhDay(new Date())
  const query = useQuery({ queryKey: qk.attendance(day), queryFn: () => repo.attendance(day) })
  const set = useMutation({
    mutationFn: ({ status, eta }: { status: AttendanceStatus; eta: string | null }) => repo.setAttendance(day, status, eta),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.attendance(day) }),
  })
  return { day, attendance: query.data ?? [], isLoading: query.isLoading, set }
}
