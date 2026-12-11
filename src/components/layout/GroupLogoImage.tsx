import type { GroupRow } from '@/types/database.types'

/** Logo rond du groupe, ou ses initiales quand aucun logo n'est défini */
export function GroupLogoImage({ group, className = 'size-9 text-sm' }: { group: Pick<GroupRow, 'name' | 'logo_url'>; className?: string }) {
  if (group.logo_url) {
    return <img src={group.logo_url} alt="" className={`${className} shrink-0 rounded-full object-cover`} />
  }
  return (
    <span aria-hidden className={`${className} grid shrink-0 place-items-center rounded-full bg-slate-800 font-black text-cyan-300`}>
      {group.name.slice(0, 2).toUpperCase()}
    </span>
  )
}
