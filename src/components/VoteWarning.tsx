/** Shown while an apartment purchase is 500 SAR or more and has no vote. Styled by .vote-warn (expenses.css). */
export default function VoteWarning() {
  return (
    <p className="vote-warn" role="note">
      فوق 500 للاستراحة يبيلها تصويت. بتنحسب الحين، بس بتطلع عليها علامة «بدون تصويت» والكل بيشوفها 👀
    </p>
  )
}
