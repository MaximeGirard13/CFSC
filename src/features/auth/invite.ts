const KEY = 'fdm.invite'

export const saveInviteCode = (code: string) => localStorage.setItem(KEY, code)
export const readInviteCode = () => localStorage.getItem(KEY)
export const clearInviteCode = () => localStorage.removeItem(KEY)

export const inviteLink = (code: string) => `${window.location.origin}/join/${code}`
