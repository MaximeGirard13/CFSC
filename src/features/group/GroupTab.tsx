import { BirthdaysCard } from './BirthdaysCard'
import { MemberList } from './MemberList'
import { OpenWeeksCard } from './OpenWeeksCard'

export function GroupTab() {
  return (
    <>
      <OpenWeeksCard />
      <BirthdaysCard />
      <MemberList />
    </>
  )
}
