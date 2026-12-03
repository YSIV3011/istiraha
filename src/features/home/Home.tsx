import TonightStrip from '../attendance/TonightStrip'

/** Dashboard home. Balances and the rest of the cards arrive in Task 12. */
export default function Home() {
  return (
    <main className="screen">
      <h1>استراحة</h1>
      <TonightStrip />
    </main>
  )
}
