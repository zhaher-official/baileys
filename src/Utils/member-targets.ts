/**
 * Helper murni untuk memilih peserta grup yang menerima broadcast (sendMessageMembers).
 */

export type GroupMemberTarget = {
	id?: string | null
	lid?: string | null
	admin?: string | null
}

export type SelectGroupMemberJidsOptions = {
	/** true (default): hanya anggota non-admin; false: semua peserta */
	onlyMember?: boolean
	/** pembanding user untuk mengeluarkan pengirim (default: user tanpa device/server) */
	isSameUser?: (a: string, b: string) => boolean
}

const defaultIsSameUser = (a: string, b: string) => {
	const user = (jid: string) => String(jid || '').split('@')[0]!.split(':')[0]!
	return user(a) !== '' && user(a) === user(b)
}

/**
 * Pilih JID penerima untuk broadcast grup.
 * - onlyMember=true  -> hanya anggota non-admin
 * - onlyMember=false -> semua peserta
 * Pengirim (meId) selalu dikeluarkan.
 */
export const selectGroupMemberJids = (
	participants: GroupMemberTarget[] = [],
	meId: string | undefined,
	options: SelectGroupMemberJidsOptions = {}
): string[] => {
	const { onlyMember = true, isSameUser = defaultIsSameUser } = options

	return participants
		.filter(p => !(onlyMember && p.admin))
		.map(p => p.id || p.lid)
		.filter((jid): jid is string => !!jid && !isSameUser(jid, meId ?? ''))
}
